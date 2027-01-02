export type DiscussionContent = {
  id: string;
  body: string;
  bodyHtml?: string | null;
  attachments?: { id: string; fileName: string; size: number }[];
};

export type DiscussionMessage = DiscussionContent & {
  at: string;
  author: { fullName: string; avatarUrl?: string | null } | null;
};

export type RecordChannel = "contracts" | "contract-appendices" | "requests";

export type ThreadFields = {
  parentId: string | null;
  updatedAt?: string;
  editedAt?: string | null;
  editableUntil?: string | null;
  canEdit: boolean;
  canDelete: boolean;
};

export type ThreadMessage = DiscussionMessage & ThreadFields & {
  author: (NonNullable<DiscussionMessage["author"]> & { department?: string }) | null;
};

export type SavedDiscussionEdit = Required<DiscussionContent> & {
  updatedAt: string;
  editedAt: string;
};

export type SavedPostEdit = SavedDiscussionEdit & { postId: string };
