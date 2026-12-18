import { stageOfSection, type PipelineConfig } from '../pipeline/pipeline-config';

/**
 * Nov 19 (Edward: "we still need to assign roles at CRM ... so that as this
 * moves along, everyone knows if the task is theirs"): a lead's task filed
 * under a pipeline stage (label "section:<stage name>") belongs to whoever
 * holds that stage's owner role on the lead -- PC stages to the Project
 * Coordinator, PM stages to the Project Manager.
 */
const ROLE_OF: Record<string, string> = { PC: 'projectCoordinator', PM: 'projectManager' };

export function stageRoleKey(labels: string[] | null | undefined, cfg?: Pick<PipelineConfig, 'stageNames' | 'stageOwners'> | null): string | null {
  const section = (labels || []).find((l) => /^section:/i.test(String(l)));
  if (!section) return null;
  // Dec 4: a renamed stage, or one handed to the other role, is found by its key, either name, and its owner today.
  const stage = stageOfSection(section.slice('section:'.length), cfg);
  return stage ? ROLE_OF[cfg?.stageOwners?.[stage.key] || stage.owner] || null : null;
}

export const roleLabel = (key: string) => (key === 'projectCoordinator' ? 'Project Coordinator' : key === 'projectManager' ? 'Project Manager' : key);
