import { SquareArrowRightIcon } from 'lucide-react';
import { enqueueSnackbar } from 'notistack';
import { useState } from 'react';
import { m } from '@/core/paraglide/messages';
import { jaclySaveCoordinator } from '@/editor';
import { useActiveProject, useProjectEditor } from '@/project';
import { ButtonLoading } from '@/ui/components/custom/button-loading';
import { useJacDevice } from '../device-context';
import { compileProject } from '../services/compilation';
import { runSimulator } from '../services/connection';
import { uploadCode } from '../services/device-operations';
import { FlashProgress, type FlashState } from './flash-progress';

export function BuildFlash() {
  const {
    state: { projectPath, fs },
  } = useActiveProject();
  const {
    actions: { controlPanel },
  } = useProjectEditor();
  const { state: jacState } = useJacDevice();
  const { device, jacProject, pkg, connectionStatus, connectionType } = jacState;
  const isSimulator = connectionType === 'wokwi';
  const [flash, setFlash] = useState<FlashState | null>(null);
  const isProcessing = flash !== null && flash.stage !== 'done' && flash.stage !== 'failed';

  async function handleBuildAndFlash() {
    if (!device || !jacProject || isProcessing) return;
    setFlash({ stage: 'preparing' });

    try {
      if (isSimulator) {
        await runSimulator(device);
        setFlash({ stage: 'done' });
        return;
      }

      await jaclySaveCoordinator.flushPendingWrites();
      if (pkg?.jaculus?.projectType === 'code' && !(await compileProject(projectPath, fs))) {
        enqueueSnackbar(m.device_build_compile_failed(), { variant: 'error' });
        setFlash({ stage: 'failed' });
        return;
      }

      const bundle = await jacProject.getFlashFiles();
      setFlash({ stage: 'waiting' });
      await uploadCode(
        bundle,
        device,
        (progress) => setFlash({ stage: 'syncing', progress }),
        () => setFlash({ stage: 'starting' }),
      );
      setFlash({ stage: 'done' });
    } catch (error) {
      setFlash({ stage: 'failed' });
      controlPanel('logs', 'expand');
      enqueueSnackbar(error instanceof Error ? error.message : m.device_build_flash_failed(), {
        variant: 'error',
      });
    }
  }

  return (
    <>
      {!isProcessing && device && jacProject && (
        <ButtonLoading
          onClick={handleBuildAndFlash}
          size="sm"
          className="gap-1 h-8 bg-blue-800 hover:bg-blue-900 text-white"
          loading={connectionStatus === 'connecting'}
          icon={<SquareArrowRightIcon className="h-4 w-4" />}
        >
          {isSimulator ? m.device_btn_run_simulator() : m.device_btn_build_flash()}
        </ButtonLoading>
      )}
      {flash && <FlashProgress state={flash} active={isProcessing} />}
    </>
  );
}
