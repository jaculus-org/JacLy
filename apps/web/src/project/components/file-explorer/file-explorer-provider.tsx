'use client';

import { debounce } from '@jaculus/jacly/utils';
import { enqueueSnackbar } from 'notistack';
import { type ChangeEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { m } from '@/core/paraglide/messages';
import { useActiveProject } from '../../state/active-project-context';
import { useProjectEditor } from '../../state/project-editor-context';
import { FileExplorerContext } from './file-explorer-context';
import { buildFileTree, loadDirectoryChildren } from './tree/helpers';
import type { FileSystemItem } from './types';

export function FileExplorerProvider({ children }: { children: ReactNode }) {
  const {
    state: { fsp, projectPath },
  } = useActiveProject();
  const { actions } = useProjectEditor();
  const { openPanel } = actions;

  const [fileTree, setFileTree] = useState<FileSystemItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const uploadInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string>(null);
  const uploadInProgress = useRef(false);

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const expandedFoldersRef = useRef(expandedFolders);

  const rootItem: FileSystemItem = {
    isRoot: true,
    name: projectPath,
    path: projectPath,
    isDirectory: true,
    children: [],
  };

  useEffect(() => {
    expandedFoldersRef.current = expandedFolders;
  }, [expandedFolders]);

  const updateTreeItem = useCallback(
    (
      nodes: FileSystemItem[],
      targetPath: string,
      updater: (node: FileSystemItem) => FileSystemItem,
    ): FileSystemItem[] => {
      return nodes.map((node) => {
        if (node.path === targetPath) {
          return updater(node);
        }
        if (node.children) {
          const newChildren = updateTreeItem(node.children, targetPath, updater);
          if (newChildren !== node.children) {
            return { ...node, children: newChildren };
          }
        }
        return node;
      });
    },
    [],
  );

  const loadTreeWithExpansion = useCallback(
    async (path: string, expandedSet: Set<string>): Promise<FileSystemItem[]> => {
      try {
        const items = await buildFileTree(fsp, path);
        await Promise.all(
          items.map(async (item) => {
            if (item.isDirectory && expandedSet.has(item.path)) {
              item.children = await loadTreeWithExpansion(item.path, expandedSet);
            }
          }),
        );
        return items;
      } catch (error) {
        console.error(`Error loading tree at ${path}:`, error);
        return [];
      }
    },
    [fsp],
  );

  const refreshTree = useCallback(
    async (isBackground = false) => {
      if (!isBackground) setLoading(true);
      try {
        const tree = await loadTreeWithExpansion(projectPath, expandedFoldersRef.current);
        setFileTree(tree);
      } catch (error) {
        console.error('Failed to load file tree:', error);
      } finally {
        if (!isBackground) setLoading(false);
      }
    },
    [projectPath, loadTreeWithExpansion],
  );

  useEffect(() => {
    void refreshTree(false);
  }, [refreshTree]);

  useEffect(() => {
    if (!projectPath || !fsp.watch) return;

    let aborted = false;
    const abortController = new AbortController();

    const debouncedRefresh = debounce(() => {
      if (!aborted) {
        void refreshTree(true);
      }
    }, 300);

    (async () => {
      try {
        const watcher = fsp.watch(projectPath, {
          recursive: true,
          signal: abortController.signal,
        });
        for await (const event of watcher) {
          void event;
          if (aborted) break;
          debouncedRefresh();
        }
      } catch (error) {
        if (!aborted) console.error('Error watching files:', error);
      }
    })();

    return () => {
      aborted = true;
      abortController.abort();
    };
  }, [projectPath, fsp, refreshTree]);

  const openItem = useCallback(
    (item: FileSystemItem) => {
      if (!item.isDirectory) {
        const path = item.path.replace(`${projectPath}/`, '');
        openPanel('code', { filePath: path });
      }
    },
    [projectPath, openPanel],
  );

  const toggleDirectory = useCallback(
    async (item: FileSystemItem) => {
      setExpandedFolders((prev) => {
        const newExpanded = new Set(prev);
        if (newExpanded.has(item.path)) {
          newExpanded.delete(item.path);
        } else {
          newExpanded.add(item.path);
        }
        return newExpanded;
      });

      if (
        !expandedFoldersRef.current.has(item.path) &&
        (!item.children || item.children.length === 0)
      ) {
        const children = await loadDirectoryChildren(fsp, item);

        setFileTree((prevTree) =>
          updateTreeItem(prevTree, item.path, (node) => ({
            ...node,
            children: children,
          })),
        );
      }
    },
    [fsp, updateTreeItem],
  );

  const selectItem = useCallback((path: string) => {
    setSelectedItem(path);
  }, []);

  const createNewFile = useCallback(
    async (item: FileSystemItem) => {
      const fileName = prompt(m.project_panel_fs_create_file_prompt({ path: item.path }));
      if (!fileName) return;
      try {
        await fsp.writeFile(`${item.path}/${fileName}`, '', 'utf-8');
        openPanel('code', {
          filePath: `${item.path}/${fileName}`.replace(`${projectPath}/`, ''),
        });
      } catch {
        enqueueSnackbar(m.project_panel_fs_create_file_error(), {
          variant: 'error',
        });
      }
    },
    [fsp, openPanel, projectPath],
  );

  const createNewDirectory = useCallback(
    async (item: FileSystemItem) => {
      const dirName = prompt(m.project_panel_fs_create_folder_prompt({ path: item.path }));
      if (!dirName) return;
      try {
        await fsp.mkdir(`${item.path}/${dirName}`);
      } catch {
        enqueueSnackbar(m.project_panel_fs_create_folder_error(), {
          variant: 'error',
        });
      }
    },
    [fsp],
  );

  const chooseUpload = useCallback((item: FileSystemItem) => {
    if (!item.isDirectory || uploadInProgress.current || !uploadInput.current) return;
    uploadTarget.current = item.path;
    uploadInput.current.value = '';
    uploadInput.current.click();
  }, []);

  async function uploadFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    const destination = uploadTarget.current;
    uploadTarget.current = null;
    event.currentTarget.value = '';
    if (!destination || !files.length || uploadInProgress.current) return;

    uploadInProgress.current = true;
    setUploading(true);
    let imported = 0;
    const conflicts: string[] = [];
    const failed: string[] = [];

    try {
      for (const file of files) {
        try {
          if (!file.name || file.name === '.' || file.name === '..' || /[\\/\0]/.test(file.name)) {
            failed.push(file.name);
            continue;
          }
          const data = new Uint8Array(await file.arrayBuffer());
          await fsp.writeFile(`${destination}/${file.name}`, data, { flag: 'wx' });
          imported++;
        } catch (error) {
          if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
            conflicts.push(file.name);
          } else {
            failed.push(file.name);
          }
        }
      }

      if (imported) {
        const expanded = new Set(expandedFoldersRef.current);
        if (destination !== projectPath) expanded.add(destination);
        expandedFoldersRef.current = expanded;
        setExpandedFolders(expanded);
        await refreshTree(true);
        enqueueSnackbar(m.project_panel_fs_upload_success({ count: imported }), {
          variant: 'success',
        });
      }
      if (conflicts.length) {
        enqueueSnackbar(m.project_panel_fs_upload_conflict({ files: conflicts.join(', ') }), {
          variant: 'warning',
        });
      }
      if (failed.length) {
        enqueueSnackbar(m.project_panel_fs_upload_failed({ files: failed.join(', ') }), {
          variant: 'error',
        });
      }
    } finally {
      uploadInProgress.current = false;
      setUploading(false);
    }
  }

  const renameItem = useCallback(
    async (item: FileSystemItem) => {
      const newName = prompt(m.project_panel_fs_rename_prompt({ name: item.name }), item.name);
      if (!newName || newName === item.name) return;
      try {
        const newPath = item.path.replace(/[^/]+$/, newName);
        await fsp.rename(item.path, newPath);
      } catch {
        enqueueSnackbar(m.project_panel_fs_rename_error(), {
          variant: 'error',
        });
      }
    },
    [fsp],
  );

  const removeItem = useCallback(
    async (item: FileSystemItem) => {
      if (!confirm(m.project_panel_fs_delete_confirm({ name: item.name }))) return;
      try {
        if (item.isDirectory) await fsp.rm(item.path, { recursive: true, force: true });
        else await fsp.unlink(item.path);
      } catch {
        enqueueSnackbar(m.project_panel_fs_delete_error(), {
          variant: 'error',
        });
      }
    },
    [fsp],
  );

  const copyPath = useCallback(
    (item: FileSystemItem) => {
      void navigator.clipboard.writeText(item.path.replace(`${projectPath}`, ''));
    },
    [projectPath],
  );

  return (
    <FileExplorerContext.Provider
      value={{
        state: { fileTree, selectedItem, loading, expandedFolders, uploading },
        actions: {
          refreshTree,
          openItem,
          toggleDirectory,
          selectItem,
          createNewFile,
          createNewDirectory,
          chooseUpload,
          renameItem,
          removeItem,
          copyPath,
        },
        meta: { rootItem, hasProject: Boolean(projectPath) },
      }}
    >
      <input
        ref={uploadInput}
        type="file"
        multiple
        hidden
        aria-label={m.project_panel_fs_upload()}
        onChange={uploadFiles}
      />
      {children}
    </FileExplorerContext.Provider>
  );
}
