"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { usePortal } from "./PortalContext";
import {
  advanceDelivery,
  canReadDelivery,
  createDeliveryRequest,
  validateDeliveryInput,
  type DeliveryActor,
  type DeliveryCommand,
  type DeliveryInput,
  type DeliveryRequest,
} from "@/lib/delivery";
import { ProductInputError } from "@/lib/product-validation";
import { getBrowserSupabase } from "@/lib/supabase/client";
import {
  insertDeliveryRequest,
  readDeliveryRequests,
  updateDeliveryRequest,
} from "@/lib/supabase/delivery";

type DeliveryValue = {
  requests: DeliveryRequest[];
  ready: boolean;
  busy: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  create: (input: DeliveryInput) => Promise<DeliveryRequest | null>;
  advance: (
    id: string,
    revision: number,
    command: DeliveryCommand,
  ) => Promise<DeliveryRequest | null>;
};
const Context = createContext<DeliveryValue | null>(null);
const STORAGE_KEY = "fgm-demo-delivery-requests";
function readDemo(): DeliveryRequest[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  const value = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(value)) throw new Error("Invalid demo requests.");
  return value;
}

export function DeliveryProvider({ children }: { children: ReactNode }) {
  const { mode, identity, account, catalogProducts, hydrated } = usePortal();
  const pathname = usePathname();
  const scope = mode + ":" + (identity?.id ?? "guest");
  const owner = useRef(scope);
  const mounted = useRef(false);
  const version = useRef(0);
  const writing = useRef(false);
  const [snapshot, setSnapshot] = useState<{
    scope: string;
    requests: DeliveryRequest[];
    ready: boolean;
    busy: boolean;
    error: string | null;
  }>({ scope: "", requests: [], ready: false, busy: false, error: null });
  const actor: DeliveryActor | null = identity
    ? { id: identity.id, role: account?.role, brandId: account?.brandId }
    : null;

  const refresh = useCallback(async () => {
    const current = ++version.current;
    if (!identity) {
      if (mounted.current)
        setSnapshot({
          scope,
          requests: [],
          ready: true,
          busy: false,
          error: null,
        });
      return;
    }
    try {
      const requests =
        mode === "demo"
          ? readDemo()
          : await readDeliveryRequests(getBrowserSupabase());
      if (
        mounted.current &&
        current === version.current &&
        owner.current === scope
      )
        setSnapshot({ scope, requests, ready: true, busy: false, error: null });
    } catch {
      if (
        mounted.current &&
        current === version.current &&
        owner.current === scope
      )
        setSnapshot({
          scope,
          requests: [],
          ready: true,
          busy: false,
          error:
            "Could not load delivery requests. Refresh and check the connection before continuing.",
        });
    }
  }, [mode, scope, identity]);

  useEffect(() => {
    mounted.current = true;
    owner.current = scope;
    void refresh();
    const reload = () => void refresh();
    const storage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && mode === "demo") void refresh();
    };
    window.addEventListener("focus", reload);
    window.addEventListener("storage", storage);
    return () => {
      mounted.current = false;
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", storage);
    };
  }, [refresh, scope, mode]);
  useEffect(() => {
    if (hydrated) void refresh();
  }, [pathname, hydrated, refresh]);

  async function mutate(
    operation: (
      all: DeliveryRequest[],
    ) => DeliveryRequest | Promise<DeliveryRequest>,
  ) {
    if (!actor || writing.current) return null;
    writing.current = true;
    const currentScope = scope;
    setSnapshot((previous) => ({
      ...previous,
      scope,
      busy: true,
      error: null,
    }));
    try {
      let result: DeliveryRequest;
      if (mode === "demo") {
        const perform = async () => {
          if (owner.current !== currentScope)
            throw new Error("Account changed.");
          const all = readDemo();
          const item = await operation(all);
          if (owner.current !== currentScope)
            throw new Error("Account changed.");
          const next = [item, ...all.filter((entry) => entry.id !== item.id)];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return { item, next };
        };
        const stored = navigator.locks
          ? await navigator.locks.request(STORAGE_KEY, perform)
          : await perform();
        result = stored.item;
        if (mounted.current && owner.current === currentScope) {
          ++version.current;
          setSnapshot({
            scope,
            requests: stored.next,
            ready: true,
            busy: false,
            error: null,
          });
        }
      } else {
        result = await operation([]);
        if (mounted.current && owner.current === currentScope) {
          ++version.current;
          setSnapshot((previous) => ({
            scope,
            requests: [
              result,
              ...(previous.scope === scope
                ? previous.requests.filter((entry) => entry.id !== result.id)
                : []),
            ],
            ready: true,
            busy: false,
            error: null,
          }));
        }
      }
      return owner.current === currentScope ? result : null;
    } catch (error) {
      if (mounted.current && owner.current === currentScope)
        setSnapshot((previous) => ({
          ...previous,
          scope,
          busy: false,
          error:
            error instanceof ProductInputError
              ? error.message
              : "This change could not be confirmed. Refresh My requests before retrying.",
        }));
      return null;
    } finally {
      writing.current = false;
    }
  }

  const requests = useMemo(
    () =>
      snapshot.scope === scope
        ? snapshot.requests
            .filter((request) =>
              canReadDelivery(
                request,
                identity
                  ? {
                      id: identity.id,
                      role: account?.role,
                      brandId: account?.brandId,
                    }
                  : null,
              ),
            )
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [snapshot, scope, identity, account],
  );
  const value: DeliveryValue = {
    requests,
    ready: hydrated && snapshot.scope === scope && snapshot.ready,
    busy: snapshot.scope === scope && snapshot.busy,
    error: snapshot.scope === scope ? snapshot.error : null,
    refresh,
    create: (input) =>
      mutate((all) => {
        validateDeliveryInput(input);
        if (mode === "supabase")
          return insertDeliveryRequest(getBrowserSupabase(), input);
        if (all.some((request) => request.id === input.id))
          throw new ProductInputError(
            "This request already exists. Check My requests before retrying.",
          );
        return createDeliveryRequest(input, actor!.id, catalogProducts);
      }),
    advance: (id, revision, command) =>
      mutate((all) => {
        if (mode === "supabase")
          return updateDeliveryRequest(
            getBrowserSupabase(),
            id,
            revision,
            command,
          );
        const current = all.find((request) => request.id === id);
        if (!current) throw new ProductInputError("Request unavailable.");
        return advanceDelivery(
          current,
          actor!,
          revision,
          command,
          catalogProducts,
        );
      }),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useDelivery() {
  const context = useContext(Context);
  if (!context) throw new Error("useDelivery needs DeliveryProvider");
  return context;
}
