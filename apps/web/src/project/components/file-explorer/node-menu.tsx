'use client';

import {
  CopyIcon,
  FilePlusIcon,
  FolderMinusIcon,
  FolderPenIcon,
  FolderPlusIcon,
  UploadIcon,
} from 'lucide-react';
import { m } from '@/core/paraglide/messages';
import { ContextMenuContent, ContextMenuItem } from '@/ui/components/context-menu';
import { useJacFileExplorer } from './file-explorer-context';
import type { FileSystemItem } from './types';

export function FileExplorerNodeMenu({ item }: { item: FileSystemItem }) {
  const {
    state: { uploading },
    actions: { createNewFile, createNewDirectory, chooseUpload, renameItem, removeItem, copyPath },
  } = useJacFileExplorer();

  return (
    <ContextMenuContent className="z-[1001]">
      {item.isDirectory && (
        <>
          <ContextMenuItem onClick={() => createNewFile(item)}>
            <FilePlusIcon size={16} className="mr-2" /> {m.project_panel_fs_new_file()}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => createNewDirectory(item)}>
            <FolderPlusIcon size={16} className="mr-2" /> {m.project_panel_fs_new_folder()}
          </ContextMenuItem>
          <ContextMenuItem disabled={uploading} onSelect={() => chooseUpload(item)}>
            <UploadIcon size={16} className="mr-2" /> {m.project_panel_fs_upload()}
          </ContextMenuItem>
        </>
      )}
      {!item.isRoot && (
        <>
          <ContextMenuItem onClick={() => renameItem(item)}>
            <FolderPenIcon size={16} className="mr-2" /> {m.project_panel_fs_rename()}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => removeItem(item)} className="text-red-500">
            <FolderMinusIcon size={16} className="mr-2" /> {m.project_panel_fs_delete()}
          </ContextMenuItem>
        </>
      )}
      <ContextMenuItem onClick={() => copyPath(item)}>
        <CopyIcon size={16} className="mr-2" /> {m.project_panel_fs_copy_path()}
      </ContextMenuItem>
    </ContextMenuContent>
  );
}
