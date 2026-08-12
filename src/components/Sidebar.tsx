/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Chat, ChatFolder } from '../types';
import { Plus, Folder, FolderPlus, Pin, Archive, Trash2, Edit2, Search, Settings, HelpCircle, LogOut, ChevronDown, ChevronRight, MessageSquare, MoreVertical, LayoutDashboard, Database, Check } from 'lucide-react';

interface SidebarProps {
  chats: Chat[];
  folders: ChatFolder[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: (agentId?: string) => void;
  onDeleteChat: (id: string) => void;
  onPinChat: (id: string, isPinned: boolean) => void;
  onArchiveChat: (id: string, isArchived: boolean) => void;
  onRenameChat: (id: string, title: string) => void;
  onClearHistory: () => void;
  onMoveChat: (chatId: string, folderId: string | null) => void;
  onOpenDashboard: () => void;
  onOpenSettings: () => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
  currentUser: any;
  onLogout: () => void;
}

export default function Sidebar({
  chats,
  folders,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onPinChat,
  onArchiveChat,
  onRenameChat,
  onClearHistory,
  onMoveChat,
  onOpenDashboard,
  onOpenSettings,
  onCreateFolder,
  onDeleteFolder,
  currentUser,
  onLogout
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'chats' | 'pinned' | 'archived'>('chats');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Filter chats by search and state
  const getFilteredChats = () => {
    let list = chats.filter(c => c.title.toLowerCase().includes(search.toLowerCase()));
    
    if (activeTab === 'pinned') {
      return list.filter(c => c.isPinned);
    } else if (activeTab === 'archived') {
      return list.filter(c => c.isArchived);
    } else {
      // standard chats
      return list.filter(c => !c.isArchived);
    }
  };

  const filteredChats = getFilteredChats();

  const toggleFolder = (folderId: string) => {
    setExpandedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFolderName.trim()) {
      onCreateFolder(newFolderName.trim());
      setNewFolderName('');
      setShowFolderModal(false);
    }
  };

  const handleRenameChatPrompt = (chatId: string, oldTitle: string) => {
    const res = prompt('Enter a new chat title:', oldTitle);
    if (res && res.trim()) {
      onRenameChat(chatId, res.trim());
    }
  };

  // Chats not linked to any folder
  const unassignedChats = filteredChats.filter(c => !c.folderId);

  return (
    <aside id="sidebar" className="w-80 bg-[#1E293B] border-r border-slate-700 text-slate-200 flex flex-col h-full font-sans overflow-hidden">
      {/* App Logo */}
      <div className="p-5 border-b border-slate-700 flex justify-between items-center bg-[#0F172A]/20">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-sky-500 rounded-lg flex items-center justify-center font-bold text-white shadow-lg shadow-sky-500/20 text-lg">Φ</div>
          <div>
            <span className="font-semibold text-white text-base tracking-tight block">MultiAI Cloud</span>
            <span className="text-[10px] text-slate-500 font-mono tracking-widest uppercase font-bold">Enterprise Failover</span>
          </div>
        </div>
      </div>

      {/* Primary Action Button */}
      <div className="p-4 space-y-3">
        <button
          id="btn_new_chat"
          onClick={() => onNewChat()}
          className="w-full flex items-center justify-between p-3 bg-slate-700/50 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
        >
          <span>New Chat</span>
          <Plus className="h-4 w-4" />
        </button>

        {/* Dashboard Toggles */}
        <div className="grid grid-cols-2 gap-2">
          <button
            id="btn_view_dashboard"
            onClick={onOpenDashboard}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold uppercase tracking-wider bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-700 transition-all cursor-pointer"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-sky-400" />
            <span>Dashboard</span>
          </button>
          <button
            id="btn_view_settings"
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold uppercase tracking-wider bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-700 transition-all cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex px-4 border-b border-slate-700 text-xs text-slate-400 font-bold uppercase tracking-wider gap-1 shrink-0">
        <button
          onClick={() => { setActiveTab('chats'); setActiveMenuId(null); }}
          className={`pb-2.5 px-1.5 border-b-2 transition-all cursor-pointer ${activeTab === 'chats' ? 'border-sky-500 text-sky-400' : 'border-transparent hover:text-slate-200'}`}
        >
          All
        </button>
        <button
          onClick={() => { setActiveTab('pinned'); setActiveMenuId(null); }}
          className={`pb-2.5 px-1.5 border-b-2 transition-all cursor-pointer ${activeTab === 'pinned' ? 'border-sky-500 text-sky-400' : 'border-transparent hover:text-slate-200'}`}
        >
          Pinned
        </button>
        <button
          onClick={() => { setActiveTab('archived'); setActiveMenuId(null); }}
          className={`pb-2.5 px-1.5 border-b-2 transition-all cursor-pointer ${activeTab === 'archived' ? 'border-sky-500 text-sky-400' : 'border-transparent hover:text-slate-200'}`}
        >
          Archived
        </button>
      </div>

      {/* Search Console */}
      <div className="px-4 py-3 shrink-0">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search discussions..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0F172A] text-xs border border-slate-700 focus:border-sky-500 focus:outline-none pl-9 pr-3 py-2.5 rounded-lg text-slate-200 placeholder-slate-500 transition-all font-sans"
          />
        </div>
      </div>

      {/* Folder management headers */}
      <div className="px-4 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5 shrink-0">
        <span>Folders & Groups</span>
        <button
          id="btn_add_folder"
          onClick={() => setShowFolderModal(true)}
          className="text-slate-500 hover:text-sky-400 flex items-center gap-0.5 cursor-pointer lowercase"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          <span>+ folder</span>
        </button>
      </div>

      {/* Folder Modal */}
      {showFolderModal && (
        <div className="mx-4 p-3 bg-[#0F172A] border border-slate-700 rounded-xl space-y-3 mb-3 shrink-0">
          <span className="text-xs font-bold text-slate-300 block">Create folder group</span>
          <form onSubmit={handleCreateFolder} className="flex gap-2">
            <input
              type="text"
              placeholder="e.g., Coding, Finance..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-lg p-1.5 text-xs outline-none focus:border-sky-500 text-slate-200"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 bg-sky-500 text-white rounded-lg text-xs font-semibold cursor-pointer hover:bg-sky-400"
            >
              Add
            </button>
          </form>
          <button
            type="button"
            onClick={() => setShowFolderModal(false)}
            className="text-[10px] text-slate-500 hover:text-slate-300 underline"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Main chat history section scrollable */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1 pb-4">
        {/* Folders List Render */}
        {activeTab === 'chats' && folders.map(folder => {
          const folderChats = filteredChats.filter(c => c.folderId === folder.id);
          const isExpanded = !!expandedFolders[folder.id];

          return (
            <div key={folder.id} className="space-y-0.5">
              <div
                className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-800/40 group text-xs text-slate-400 font-semibold cursor-pointer transition-all"
                onClick={() => toggleFolder(folder.id)}
              >
                <div className="flex items-center gap-2">
                  {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-slate-500" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-500" />}
                  <Folder className="h-3.5 w-3.5 text-blue-400" />
                  <span className="text-slate-200 truncate">{folder.name}</span>
                  <span className="text-[10px] bg-slate-800 text-slate-500 px-1.5 rounded-full font-mono">{folderChats.length}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Are you sure you want to delete folder "${folder.name}"? Chats won't be deleted.`)) {
                      onDeleteFolder(folder.id);
                    }
                  }}
                  className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-400 p-0.5 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              {isExpanded && (
                <div className="pl-5 space-y-0.5 border-l border-slate-800 ml-3.5 mb-1 pt-0.5">
                  {folderChats.length === 0 ? (
                    <div className="text-[10px] text-slate-600 py-1 pl-2 font-mono">Empty folder</div>
                  ) : (
                    folderChats.map(chat => (
                      <div
                        key={chat.id}
                        className={`group relative flex items-center justify-between p-2 rounded-lg text-xs transition-all cursor-pointer ${
                          activeChatId === chat.id ? 'bg-sky-500/10 border border-sky-500/20 text-sky-400 font-medium' : 'text-slate-300 hover:bg-slate-800/40'
                        }`}
                        onClick={() => onSelectChat(chat.id)}
                      >
                        <div className="flex items-center gap-2 truncate pr-6">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span className="truncate">{chat.title}</span>
                          {chat.isPinned && <Pin className="h-3 w-3 text-amber-500 shrink-0 rotate-45" />}
                        </div>

                        {/* Menu context dropdown */}
                        <div className="absolute right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(activeMenuId === chat.id ? null : chat.id);
                            }}
                            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700 cursor-pointer"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {activeMenuId === chat.id && (
                          <div className="absolute top-8 right-1 bg-slate-950 border border-slate-800 rounded-lg shadow-xl z-20 w-44 py-1 text-[11px] text-slate-300">
                            <button
                              onClick={(e) => { e.stopPropagation(); onPinChat(chat.id, !chat.isPinned); setActiveMenuId(null); }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                            >
                              <Pin className="h-3 w-3" />
                              {chat.isPinned ? 'Unpin' : 'Pin'}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onArchiveChat(chat.id, !chat.isArchived); setActiveMenuId(null); }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                            >
                              <Archive className="h-3 w-3" />
                              {chat.isArchived ? 'Restore' : 'Archive'}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleRenameChatPrompt(chat.id, chat.title); setActiveMenuId(null); }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                            >
                              <Edit2 className="h-3 w-3" />
                              Rename
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onMoveChat(chat.id, null); setActiveMenuId(null); }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                            >
                              <Folder className="h-3 w-3 text-red-400" />
                              Remove folder
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); if (confirm('Delete chat?')) onDeleteChat(chat.id); setActiveMenuId(null); }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-900 text-red-400 flex items-center gap-1.5"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Unassigned or Non-Folder Chats list */}
        <div className="space-y-0.5 pt-2">
          {activeTab === 'chats' && unassignedChats.length > 0 && (
            <div className="px-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-slate-500 mb-3 mt-2">Recent Sessions</div>
          )}

          {filteredChats.filter(c => activeTab !== 'chats' ? true : !c.folderId).map(chat => (
            <div
              key={chat.id}
              className={`group relative flex items-center justify-between p-2.5 rounded-xl text-xs transition-all cursor-pointer ${
                activeChatId === chat.id
                  ? 'bg-sky-500/10 border border-sky-500/20 text-sky-400 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              onClick={() => onSelectChat(chat.id)}
            >
              <div className="flex items-center gap-2 truncate pr-6">
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate">{chat.title}</span>
                {chat.isPinned && <Pin className="h-3 w-3 text-amber-500 shrink-0 rotate-45" />}
              </div>

              {/* Action Dropdown Menu */}
              <div className="absolute right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveMenuId(activeMenuId === chat.id ? null : chat.id);
                  }}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700 cursor-pointer"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>
              </div>

              {activeMenuId === chat.id && (
                <div className="absolute top-8 right-1 bg-slate-950 border border-slate-800 rounded-lg shadow-xl z-20 w-44 py-1 text-[11px] text-slate-300">
                  <button
                    onClick={(e) => { e.stopPropagation(); onPinChat(chat.id, !chat.isPinned); setActiveMenuId(null); }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                  >
                    <Pin className="h-3 w-3" />
                    {chat.isPinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); onArchiveChat(chat.id, !chat.isArchived); setActiveMenuId(null); }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                  >
                    <Archive className="h-3 w-3" />
                    {chat.isArchived ? 'Restore' : 'Archive'}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRenameChatPrompt(chat.id, chat.title); setActiveMenuId(null); }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-900 flex items-center gap-1.5"
                  >
                    <Edit2 className="h-3 w-3" />
                    Rename
                  </button>

                  {/* Move to Folder option list */}
                  {folders.length > 0 && (
                    <div className="border-t border-slate-900 my-1 pt-1">
                      <div className="px-3 py-1 text-[10px] text-slate-500 font-bold uppercase tracking-wider">Move to:</div>
                      {folders.map(f => (
                        <button
                          key={f.id}
                          onClick={(e) => { e.stopPropagation(); onMoveChat(chat.id, f.id); setActiveMenuId(null); }}
                          className="w-full text-left px-4 py-1 hover:bg-slate-900 text-[10px] flex items-center gap-1.5"
                        >
                          <Folder className="h-2.5 w-2.5 text-blue-400" />
                          {f.name}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={(e) => { e.stopPropagation(); if (confirm('Delete chat?')) onDeleteChat(chat.id); setActiveMenuId(null); }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-900 text-red-400 flex items-center gap-1.5 border-t border-slate-900"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}

          {filteredChats.length === 0 && (
            <div className="text-slate-600 text-center py-10 text-xs font-mono">No discussions found</div>
          )}
        </div>
      </div>

      {/* Account / User Panel footer */}
      <div className="mt-auto p-4 border-t border-slate-700 bg-[#1E293B]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3 p-1 hover:bg-slate-700/50 rounded-lg cursor-pointer transition-colors flex-1 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-400 to-indigo-500 flex items-center justify-center text-white font-bold text-sm shrink-0">
              {currentUser.displayName[0].toUpperCase()}
            </div>
            <div className="text-xs min-w-0">
              <div className="font-medium text-slate-200 truncate">{currentUser.displayName}</div>
              <div className="text-[10px] text-slate-500 truncate">{currentUser.email}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            title="Log out"
            className="p-2 hover:bg-red-950/20 text-slate-500 hover:text-red-400 rounded-lg transition-colors cursor-pointer shrink-0 ml-1"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={onClearHistory}
          className="w-full py-2 px-2 hover:bg-red-950/20 text-[10px] font-bold text-slate-500 hover:text-red-400 border border-slate-700 hover:border-red-900/40 rounded-md transition-colors cursor-pointer text-center flex items-center justify-center gap-1 uppercase"
        >
          <Trash2 className="h-3 w-3" />
          Clear All History
        </button>
      </div>
    </aside>
  );
}
