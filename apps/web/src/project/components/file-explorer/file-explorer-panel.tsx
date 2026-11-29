'use client';

import { UploadIcon } from 'lucide-react';
import { m } from '@/core/paraglide/messages';
import { ContextMenu, ContextMenuTrigger } from '@/ui/components/context-menu';
import { ButtonLoading } from '@/ui/components/custom/button-loading';
import { useJacFileExplorer } from './file-explorer-context';
import { FileExplorerNodeMenu } from './node-menu';
import { FileExplorerTree } from './tree/tree';

export function FileExplorerPanel() {
  const {
    actions: { chooseUpload },
    state: { uploading },
    meta: { rootItem, hasProject },
  } = useJacFileExplorer();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-1.5">
        <ButtonLoading
          size="sm"
          variant="ghost"
          icon={<UploadIcon />}
          loading={uploading}
          disabled={!hasProject}
          onClick={() => chooseUpload(rootItem)}
        >
          {m.project_panel_fs_upload_root()}
        </ButtonLoading>
      </div>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className="min-h-0 flex-1 overflow-auto p-1">
            <FileExplorerTree />
          </div>
        </ContextMenuTrigger>
        <FileExplorerNodeMenu item={rootItem} />
      </ContextMenu>
    </div>
  );
}
