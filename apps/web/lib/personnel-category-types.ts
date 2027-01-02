export type CategoryKind="receives"|"degree"|"certificate"|"salary_areas";
export type CategoryItem={code?:number;attachment?:boolean;id:string;name:string;active:boolean;version:number;creatorName?:string|null;createdAt?:string;amount?:string;sortOrder?:number;system?:boolean;updaterName?:string|null;updatedAt?:string|null};
export type CategoryHistoryQuery={from?:string;to?:string;action?:"create"|"update"|"delete"|"status";page?:number};
export type SettingDifference = { label: string; before: string; after: string; changed: boolean };
export type CategoryHistory = {
  entries: {
    id: string; action: string; createdAt: string; actor: string | null; changedFields: string[];
    details?: SettingDifference[];
    // Where a page words an entry itself or lists values under it.
    verb?: string; lines?: string[]; actorAvatarUrl?: string | null;
  }[];
  nextPage: number | null;
};
export type CategoryImportBatch={job:string;actor:string|null;started:string;finished:string;total:number;success:number;fields?:number[];columns?:string[];rows?:{cells:string[];error?:string}[]};
