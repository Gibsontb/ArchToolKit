/**
 * Disposition and method per item: what happens to it (rehost, relocate,
 * retire ...) and how it moves (replicate, rebuild, relocate-hcx, managed-db).
 *
 * Explicit values win: the workload's own Disposition, then (after the
 * powered-off retire check) the app's Route. Otherwise the defaults of design
 * section 2.5 step 1 apply, in order. Safety rules override even an explicit
 * value, because the alternative is a broken migration rather than a worse one:
 *
 *  - a domain controller is never replicated (USN rollback): it is rebuilt and
 *    promoted (`shape.dc-rebuild`);
 *  - known RDM/shared-device blockers withhold replication while preserving
 *    the requested disposition for manual architecture and recovery review;
 *  - nothing is left in the plan with a method its disposition cannot use.
 *
 * A greenfield item (disposition `new`, addendum A.1.7) is built, not moved:
 * its method is `rebuild`, and the readiness-driven dispositions (powered-off
 * retire, relocate for move blockers, replicate an unimageable EOL OS) never
 * apply to it, because there is nothing on the source to read them from.
 *
 * Pure, and imported by the rules at runtime, so it must not import the engine.
 */

import { error, info, warning,              } from '../../../core/findings.js';
import { isHyperscaler,               } from '../../platforms.js';
import { imageFor, isUnavailable } from '../images.js';
import { supportStatus } from '../os.js';
                                                                                              

                                           

export function isDatabase(item          )                   {
  return 'engine' in item;
}

/** Readiness checks (vm-readiness.ts ids) that replication cannot carry: the VM moves as a VM. */
export const RELOCATE_BLOCKERS                    = ['rdm-physical', 'multi-writer', 'passthrough'];

/** The rule id recorded when a domain controller is forced to rebuild. */
export const DC_REBUILD = 'shape.dc-rebuild';
export const DC_SOURCE = 'https://learn.microsoft.com/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controllers-hyper-v';

                            
                                    
                          
                                                               
                             
                                                          
                       
                                        
 

/** Route to method, as design section 2.5 step 1. */
export function methodFor(disposition             )         {
  switch (disposition) {
    case 'rehost':
      return 'replicate';
    case 'relocate':
      return 'relocate-hcx';
    case 'replatform':
    case 'refactor':
    case 'new':
      return 'rebuild';
    default:
      return 'none';
  }
}

export function hasRelocateBlocker(w          )          {
  const f = w.facts;
  if (!f) return false;
  if ((f.rdmGib ?? 0) > 0 || f.sharedDisks || f.passthrough) return true;
  return (f.readiness ?? []).some((r) => r.severity === 'blocker' && RELOCATE_BLOCKERS.includes(r.id));
}

export function isRetireCandidate(w          )          {
  const f = w.facts;
  return !!f && f.powerState === 'poweredOff' && (f.readiness ?? []).some((r) => r.id === 'retire');
}

/** No image on any allowed hyperscaler, and past extended support on `today`. */
export function isUnimageableEol(w          , requirements              , today        )          {
  if (supportStatus(w.os, today) !== 'end-of-life') return false;
  const clouds = requirements.allowed.filter(isHyperscaler);
  if (clouds.length === 0) return false;
  return clouds.every((p          ) => isUnavailable(imageFor(w.os, p, { licence: w.licence })));
}

function place(disposition             , explicit         , why        , findings            = [], method = methodFor(disposition))            {
  return { disposition, method, explicit, why, findings };
}

/** The one line the decision record prints for a greenfield item. */
export const NEW_WHY = 'A new service: built on the target from the design; nothing moves.';

/**
 * The workload's disposition and method before database coupling (the engine
 * turns a managed database's hosts into replatform / managed-db afterwards).
 * `appIsNew`: the app is a new service (its route is `new`, or its app plan's
 * origin is `new`); the workload's own disposition still wins over it.
 */
export function workloadPlacement(w          , app                 , requirements              , today        , appIsNew = false, componentDisposition              )            {
  let p           ;
  if (w.disposition === 'new') p = place('new', true, NEW_WHY);
  else if (w.disposition) p = place(w.disposition, true, `Set on the workload: ${w.disposition}.`);
  else if (appIsNew || app?.route === 'new') p = place('new', true, `${NEW_WHY} (the app ${app?.name ?? w.app} is new)`);
  else if (isRetireCandidate(w)) p = place('retire', false, 'Powered off for more than 90 days: retire rather than migrate.');
  else if (app?.route) p = place(app.route, true, `The app ${app.name} is routed ${app.route}.`);
  else if (componentDisposition) p = place(componentDisposition, false, `The selected application component target requires ${componentDisposition}.`);
  else if (w.role === 'ad-dc') p = place('replatform', false, 'A domain controller is rebuilt and promoted, never replicated (USN rollback).');
  else if (hasRelocateBlocker(w)) p = place('relocate', false, 'Has a physical RDM, shared disk or passthrough device that replication cannot carry: it moves as a VM (HCX / vMotion).');
  else if (isUnimageableEol(w, requirements, today)) {
    p = place('rehost', false, 'No current image on any allowed cloud and past extended support: replicate it as it is.', [
      warning('plan.os.eol-replicate', `${w.name}: ${w.os} has no current image on any allowed cloud and is past extended support, so it is replicated as it is. Upgrade it after landing.`, {
        path: `workloads.${w.id}.os`,
        remediation: 'Plan the in-place upgrade (or rebuild) as the first change after cutover.',
      }),
    ]);
  } else if (w.role === 'appliance') p = place('relocate', false, 'An appliance moves as a VM: vendors support their image on vSphere, not a rebuild.');
  else p = place('rehost', false, 'Default: rehost by replication.');

  const findings = [...p.findings];
  let { disposition, method } = p;
  if (disposition === 'refactor') {
    findings.push(info('plan.refactor.out-of-scope', `${w.name}: refactor is out of scope for generated IaC beyond the landing zone.`, {
      path: `workloads.${w.id}.disposition`,
    }));
  }
  if (w.role === 'ad-dc' && method === 'replicate') {
    findings.push(warning('plan.dc.rebuild-forced', `${w.name} is a domain controller: rebuilt and promoted, not replicated, whatever its route says.`, {
      path: `workloads.${w.id}.disposition`,
      remediation: 'Build a new DC on the target, promote it, move the FSMO roles, then demote the old one.',
      source: DC_SOURCE,
    }));
    disposition = 'replatform';
    method = 'rebuild';
  }
  if (method === 'replicate' && hasRelocateBlocker(w)) {
    findings.push(error('plan.blocker.replicate', `${w.name} has a move blocker (RDM, shared disk or passthrough) that replication cannot carry. The requested ${disposition} route is recorded but is not executable.`, {
      path: `workloads.${w.id}.disposition`,
      remediation: 'Record a separately reviewed target architecture, data migration runbook and recovery design. A shared-storage planning record does not authorize replication; remove the source blocker and refresh the source evidence before reconsidering this route.',
    }));
    method = 'none';
  }
  return { ...p, disposition, method, findings };
}
