import type { Data } from "../form/types";

export type FormRecord = {
  id: string;
  data: Data;
  published: boolean;
  owner?: string;
  created_at?: string;
  workspace?: WorkspaceMeta;
};

export type WorkspaceMeta = {
  form_id: string;
  folder_id: string | null;
  is_favorite: boolean;
  is_archived: boolean;
  deleted_at: string | null;
  public_visible: boolean;
  custom_slug: string | null;
  tags: string[];
};

export type FolderRecord = {
  id: string;
  name: string;
  created_at?: string;
};
