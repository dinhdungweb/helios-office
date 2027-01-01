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

export type SavedPostEdit = Required<DiscussionContent> & {
  postId: string;
  updatedAt: string;
  editedAt: string;
};
