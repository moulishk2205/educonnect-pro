import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { MMKV } from 'react-native-mmkv';

const storage = new MMKV({ id: 'child-store' });
const mmkvStorage = {
  getItem: (key: string) => storage.getString(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
};

export interface ChildSummary {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  rollNo: string | null;
  class?: string;
  section?: string;
  sectionId?: string;
  photoUrl?: string;
}

interface ChildState {
  children: ChildSummary[];
  activeChildId: string | null;
  activeChild: ChildSummary | null;

  setChildren: (children: ChildSummary[]) => void;
  setActiveChild: (id: string) => void;
}

export const useChildStore = create<ChildState>()(
  persist(
    (set, get) => ({
      children: [],
      activeChildId: null,
      activeChild: null,

      setChildren: (children) => {
        const activeChildId = get().activeChildId ?? children[0]?.id ?? null;
        const activeChild = children.find((c) => c.id === activeChildId) ?? children[0] ?? null;
        set({ children, activeChildId, activeChild });
      },

      setActiveChild: (id) => {
        const activeChild = get().children.find((c) => c.id === id) ?? null;
        set({ activeChildId: id, activeChild });
      },
    }),
    {
      name: 'child-storage',
      storage: createJSONStorage(() => mmkvStorage),
    }
  )
);
