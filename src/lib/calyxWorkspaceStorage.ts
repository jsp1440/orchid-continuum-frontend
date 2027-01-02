import { STORAGE_KEY } from "@/lib/calyxConversation";

export type CalyxWorkspacePreferences = {
  conversationId?: string;
  projectId?: string;
  speakReplies?: boolean;
};

export function readCalyxWorkspacePreferences(): CalyxWorkspacePreferences | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const preferences = parsed as Record<string, unknown>;
    if (
      (preferences.projectId !== undefined && typeof preferences.projectId !== "string") ||
      (preferences.conversationId !== undefined && typeof preferences.conversationId !== "string") ||
      (preferences.speakReplies !== undefined && typeof preferences.speakReplies !== "boolean")
    ) return null;
    return preferences as CalyxWorkspacePreferences;
  } catch {
    return null;
  }
}

export type CalyxWorkspaceSnapshot = {
  conversationId: string | undefined;
  projectId: string;
  speakReplies: boolean;
};

// Save the complete current snapshot; undefined explicitly clears the old conversation.
export function writeCalyxWorkspacePreferences(preferences: CalyxWorkspaceSnapshot): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export function clearCalyxWorkspacePreferences(): boolean {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
