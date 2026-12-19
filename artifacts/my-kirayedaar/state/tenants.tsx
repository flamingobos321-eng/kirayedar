import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@clerk/expo";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type DocumentKind =
  | "Agreement copy"
  | "PAN card"
  | "Aadhaar card"
  | "Driving licence"
  | "College / School ID";

export type TenantDocument = {
  kind: DocumentKind;
  name: string;
  uri?: string;
  documentId?: string;
};

export type LocalTenantDocument = TenantDocument & { uri: string };

type DocumentsByTenant = Record<string, LocalTenantDocument[]>;

type TenantDocumentsContextValue = {
  ready: boolean;
  documentsByTenant: DocumentsByTenant;
  saveTenantDocuments: (tenantId: string, documents: LocalTenantDocument[]) => void;
  clearTenantDocuments: (tenantId: string) => void;
};

const STORAGE_PREFIX = "my-kirayedaar:local-documents:v1:";
const TenantDocumentsContext = createContext<TenantDocumentsContextValue | null>(null);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  const [documentsByTenant, setDocumentsByTenant] = useState<DocumentsByTenant>({});
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const ready = Boolean(userId) && loadedUserId === userId;

  useEffect(() => {
    let active = true;
    setDocumentsByTenant({});
    setLoadedUserId(null);

    if (!userId) return () => { active = false; };

    AsyncStorage.getItem(`${STORAGE_PREFIX}${userId}`)
      .then((stored) => {
        if (!active) return;
        const parsed = stored ? (JSON.parse(stored) as DocumentsByTenant) : {};
        setDocumentsByTenant(parsed && typeof parsed === "object" ? parsed : {});
      })
      .catch(() => {
        if (active) setDocumentsByTenant({});
      })
      .finally(() => {
        if (active) setLoadedUserId(userId);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !ready) return;
    AsyncStorage.setItem(
      `${STORAGE_PREFIX}${userId}`,
      JSON.stringify(documentsByTenant),
    ).catch(() => undefined);
  }, [documentsByTenant, ready, userId]);

  const saveTenantDocuments = useCallback(
    (tenantId: string, documents: LocalTenantDocument[]) => {
      setDocumentsByTenant((current) => ({ ...current, [tenantId]: documents }));
    },
    [],
  );

  const clearTenantDocuments = useCallback((tenantId: string) => {
    setDocumentsByTenant((current) => {
      const next = { ...current };
      delete next[tenantId];
      return next;
    });
  }, []);

  return (
    <TenantDocumentsContext.Provider
      value={{
        ready,
        documentsByTenant,
        saveTenantDocuments,
        clearTenantDocuments,
      }}
    >
      {children}
    </TenantDocumentsContext.Provider>
  );
}

export function useTenantDocuments() {
  const context = useContext(TenantDocumentsContext);
  if (!context) {
    throw new Error("useTenantDocuments must be used inside TenantProvider");
  }
  return context;
}
