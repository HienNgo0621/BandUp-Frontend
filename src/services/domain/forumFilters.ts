export const forumParts={Writing:['Task 1','Task 2'],Speaking:['Part 1','Part 2','Part 3'],Other:[]} as const;
export const normalizeForumTag=(s:string)=>s.trim().replace(/^#+/,'').toLowerCase().replace(/[\s_-]+/g,'');
export function matchesForumFilters(tags:string[],selected:string[],part:string){const keys=new Set(tags.map(normalizeForumTag));return (!part||keys.has(normalizeForumTag(part)))&&selected.every(t=>keys.has(normalizeForumTag(t)));}
