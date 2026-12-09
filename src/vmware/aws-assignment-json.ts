import {parseUniqueJson} from '../core/strict-json.ts';

// Identity evidence can contain tens of thousands of source rows. Quote files
// retain their separate smaller bound; ordinary JSON callers keep their defaults.
export const INVENTORY_ASSIGNMENT_MAX_BYTES=128*1024*1024;
export const INVENTORY_ASSIGNMENT_QUOTE_MAX_BYTES=16*1024*1024;
export const INVENTORY_PRICING_PACK_MAX_BYTES=256*1024*1024;
export function parseInventoryAssignmentJson(source:string):unknown{
 if(source.length>INVENTORY_ASSIGNMENT_MAX_BYTES||new TextEncoder().encode(source).length>INVENTORY_ASSIGNMENT_MAX_BYTES)throw Error('Inventory assignment exceeds128MiB.');
 return parseUniqueJson(source,{maxCharacters:INVENTORY_ASSIGNMENT_MAX_BYTES,maxNodes:1000000});
}
