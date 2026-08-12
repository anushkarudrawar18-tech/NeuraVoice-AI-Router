/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProviderId, AppSettings, Message, ProviderStatus, ModelConfig } from '../src/types';
import { Database } from './db';
import { ProviderFactory, PROVIDERS_CONFIG, AIProvider } from './providers';

// Standard priority queue for routing
export const FAILOVER_PRIORITY_ORDER: ProviderId[] = [
  'openai',
  'anthropic',
  'gemini',
  'groq',
  'openrouter',
  'deepseek',
  'ollama'
];

// Helper to check if a model's token limit has been exhausted
export function isModelExhausted(modelId: string, metrics: any): boolean {
  const used = metrics.modelTokensUsed?.[modelId] || 0;
  let limit = 30000; // Default fallback limit
  
  // Look up model's configured limit
  for (const pid of FAILOVER_PRIORITY_ORDER) {
    const pConf = PROVIDERS_CONFIG[pid];
    if (pConf) {
      const m = pConf.models.find(mod => mod.id === modelId);
      if (m) {
        limit = m.tokenLimit || 30000;
        break;
      }
    }
  }
  return used >= limit;
}

// Find the first healthy, non-exhausted provider and model
export function getFirstAvailableTarget(metrics: any, settings: AppSettings): RouteTarget {
  const providerStatus = metrics.providerStatus || {};
  
  const isAvailable = (pid: ProviderId): boolean => {
    const status = providerStatus[pid];
    return status === 'healthy' || status === 'degraded';
  };

  for (const pid of FAILOVER_PRIORITY_ORDER) {
    if (isAvailable(pid)) {
      const pConf = PROVIDERS_CONFIG[pid];
      if (pConf) {
        // Find first model of this provider that is not exhausted
        for (const model of pConf.models) {
          if (!isModelExhausted(model.id, metrics)) {
            return {
              providerId: pid,
              modelId: model.id,
              fallbackChain: []
            };
          }
        }
      }
    }
  }

  // Absolute fallback if everything is somehow exhausted/offline
  return {
    providerId: 'gemini',
    modelId: 'gemini-3.5-flash',
    fallbackChain: []
  };
}

// Helper to find the cheapest model across all healthy and non-exhausted providers
export function findCheapestModel(healthyProviders: ProviderId[], metrics: any): { providerId: ProviderId; model: ModelConfig } {
  let cheapest: { providerId: ProviderId; model: ModelConfig } | null = null;

  healthyProviders.forEach(pid => {
    const pConf = PROVIDERS_CONFIG[pid];
    if (!pConf) return;

    pConf.models.forEach(model => {
      // Skip if this specific model is exhausted
      if (isModelExhausted(model.id, metrics)) return;

      // Find the one with lowest combined cost (input + output)
      const combinedCost = model.costPerInputToken + model.costPerOutputToken;
      if (!cheapest || combinedCost < (cheapest.model.costPerInputToken + cheapest.model.costPerOutputToken)) {
        cheapest = { providerId: pid, model };
      }
    });
  });

  // Default fallback if nothing found
  return cheapest || {
    providerId: 'gemini',
    model: PROVIDERS_CONFIG.gemini.models[0]
  };
}

export interface RouteTarget {
  providerId: ProviderId;
  modelId: string;
  fallbackChain: ProviderId[];
}

export class SmartRouter {
  /**
   * Determine the target provider and model based on settings and routing mode,
   * taking into account health, simulation status, and token exhaustion.
   */
  static getRouteTarget(settings: AppSettings): RouteTarget {
    const metrics = Database.getMetrics();
    const providerStatus = metrics.providerStatus || {};

    // Helper to check if a provider is healthy/available
    const isAvailable = (pid: ProviderId): boolean => {
      const status = providerStatus[pid];
      return status === 'healthy' || status === 'degraded';
    };

    const healthyProviders = FAILOVER_PRIORITY_ORDER.filter(isAvailable);

    // 1. Manual Routing Mode
    if (settings.routingMode === 'manual') {
      const selected = settings.currentProvider;
      const modelSelected = settings.currentModel;

      const available = isAvailable(selected);
      const exhausted = isModelExhausted(modelSelected, metrics);

      if (available && !exhausted) {
        return {
          providerId: selected,
          modelId: modelSelected,
          fallbackChain: []
        };
      } else {
        // If manual selection is dead or exhausted, and autoSwitch is true, fail over to the next best target!
        if (settings.autoSwitch) {
          const fallbackTarget = getFirstAvailableTarget(metrics, settings);
          // Auto update settings to propagate the new active model to the UI
          settings.currentProvider = fallbackTarget.providerId;
          settings.currentModel = fallbackTarget.modelId;
          Database.saveSettings(settings);

          return {
            providerId: fallbackTarget.providerId,
            modelId: fallbackTarget.modelId,
            fallbackChain: [selected]
          };
        }
        // Otherwise stick to selected (it will fail cleanly)
        return {
          providerId: selected,
          modelId: modelSelected,
          fallbackChain: []
        };
      }
    }

    // 2. Cost Optimized Mode
    if (settings.routingMode === 'cost_optimized') {
      if (healthyProviders.length > 0) {
        const cheapest = findCheapestModel(healthyProviders, metrics);
        return {
          providerId: cheapest.providerId,
          modelId: cheapest.model.id,
          fallbackChain: []
        };
      }
    }

    // 3. Auto Mode (First healthy, non-exhausted provider/model in priority order)
    const bestTarget = getFirstAvailableTarget(metrics, settings);
    return bestTarget;
  }

  /**
   * Execute chat logic with automatic failover and token consumption tracking
   */
  static async executeChatWithFailover(
    messages: Message[],
    systemPrompt: string,
    settings: AppSettings,
    customApiKey?: string,
    onChunk?: (text: string) => void
  ): Promise<{
    text: string;
    providerUsed: ProviderId;
    modelUsed: string;
    fallbackChain: ProviderId[];
    tokensIn: number;
    tokensOut: number;
  }> {
    const initialTarget = this.getRouteTarget(settings);
    let currentProviderId = initialTarget.providerId;
    let currentModelId = initialTarget.modelId;
    let chain = [...initialTarget.fallbackChain];

    const metrics = Database.getMetrics();
    const providerStatus = metrics.providerStatus || {};

    const maxRetries = settings.autoSwitch ? settings.retryCount || 3 : 1;
    let attempt = 0;

    while (attempt < maxRetries) {
      attempt++;
      // Check if current provider has a SIMULATED OUTAGE
      const status = providerStatus[currentProviderId];
      const isSimulatedOutage = status === 'simulated_outage';

      // Check if current model has been exhausted
      const isExhausted = isModelExhausted(currentModelId, metrics);

      // Log the attempt
      console.log(`[Router] Attempt ${attempt} utilizing ${currentProviderId} (${currentModelId})...`);

      try {
        if (isSimulatedOutage) {
          throw new Error(`[Simulated Outage] Service Unavailable: Rate Limit Exceeded or API Quota Exhausted for provider "${currentProviderId}"`);
        }

        if (isExhausted) {
          throw new Error(`[Exhausted] Token Limit Exceeded: The simulation limit for model "${currentModelId}" has been fully consumed.`);
        }

        // Initialize actual provider
        const provider = ProviderFactory.getProvider(currentProviderId);
        
        // Execute generator
        let result;
        if (onChunk) {
          result = await provider.streamResponse(
            messages,
            systemPrompt,
            { ...settings, currentModel: currentModelId },
            onChunk,
            customApiKey
          );
        } else {
          result = await provider.generateResponse(
            messages,
            systemPrompt,
            { ...settings, currentModel: currentModelId },
            customApiKey
          );
        }

        // Increment provider usage metrics and deduct token remaining
        const liveMetrics = Database.getMetrics();
        liveMetrics.providerUsage[currentProviderId] = (liveMetrics.providerUsage[currentProviderId] || 0) + 1;
        liveMetrics.tokenUsage.input += result.tokensIn;
        liveMetrics.tokenUsage.output += result.tokensOut;
        
        // Accumulate specific model token usage
        if (!liveMetrics.modelTokensUsed) {
          liveMetrics.modelTokensUsed = {};
        }
        const totalUsed = result.tokensIn + result.tokensOut;
        liveMetrics.modelTokensUsed[currentModelId] = (liveMetrics.modelTokensUsed[currentModelId] || 0) + totalUsed;

        if (chain.length > 0) {
          liveMetrics.fallbackCount += 1;
        }
        Database.saveMetrics(liveMetrics);

        // If the model was switched automatically during this process, sync back to persistent settings
        if (currentModelId !== settings.currentModel || currentProviderId !== settings.currentProvider) {
          const freshSettings = Database.getSettings();
          freshSettings.currentProvider = currentProviderId;
          freshSettings.currentModel = currentModelId;
          Database.saveSettings(freshSettings);
        }

        return {
          text: result.text,
          providerUsed: currentProviderId,
          modelUsed: currentModelId,
          fallbackChain: chain,
          tokensIn: result.tokensIn,
          tokensOut: result.tokensOut
        };

      } catch (error: any) {
        console.warn(`[Router] Failure on provider ${currentProviderId} / model ${currentModelId}: ${error.message}`);
        Database.logError(currentProviderId, currentModelId, error.message);

        if (!settings.autoSwitch || attempt >= maxRetries) {
          throw error; // Propagate error if autoSwitch is off or exhausted retries
        }

        // Record fallback state
        chain.push(currentProviderId);

        // Find next healthy and non-exhausted provider/model in priority list
        const nextIndex = FAILOVER_PRIORITY_ORDER.indexOf(currentProviderId) + 1;
        let foundNext = false;
        
        for (let i = nextIndex; i < FAILOVER_PRIORITY_ORDER.length; i++) {
          const nextPid = FAILOVER_PRIORITY_ORDER[i];
          const nextStatus = providerStatus[nextPid];
          if (nextStatus === 'healthy' || nextStatus === 'degraded') {
            // Find a non-exhausted model for this provider
            const pConf = PROVIDERS_CONFIG[nextPid];
            const nonExhaustedModel = pConf?.models.find(m => !isModelExhausted(m.id, metrics));
            if (nonExhaustedModel) {
              currentProviderId = nextPid;
              currentModelId = nonExhaustedModel.id;
              foundNext = true;
              break;
            }
          }
        }

        if (foundNext) {
          // If streaming, send a special info signal to let the client know about the provider change
          if (onChunk) {
            onChunk(`\n\n*[System: Automatic failover triggered. "${chain[chain.length - 1]}" is exhausted/offline. Seamlessly routing conversation to "${currentProviderId}"...]*\n\n`);
          }
        } else {
          // If no remaining providers are healthy/unexhausted, try Google Gemini as a absolute fallback
          if (currentProviderId !== 'gemini' && !isModelExhausted('gemini-3.5-flash', metrics)) {
            currentProviderId = 'gemini';
            currentModelId = 'gemini-3.5-flash';
            if (onChunk) {
              onChunk(`\n\n*[System: Critical failover. Routing to Google Gemini absolute fallback...]*\n\n`);
            }
          } else {
            throw new Error(`Critical: All available providers or model token limits failed/exhausted. Final failure: ${error.message}`);
          }
        }
      }
    }

    throw new Error(`Failed to generate response after ${maxRetries} attempts.`);
  }
}
