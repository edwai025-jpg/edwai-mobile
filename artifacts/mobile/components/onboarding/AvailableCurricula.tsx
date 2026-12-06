import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import api, { SetupOption } from "@/services/api";

import { Btn, Collapsible, errorText, Loading, Notice, SetupSelect, usePalette } from "./SetupKit";

/** Informational catalogue browser. Never writes profile data or changes the learning source. */
export default function AvailableCurricula({ compact = false }: { compact?: boolean }) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const [stateId, setStateId] = useState<number | null>(null);
  const [boardId, setBoardId] = useState<number | null>(null);
  const [states, setStates] = useState<SetupOption[]>([]);
  const [boards, setBoards] = useState<SetupOption[]>([]);
  const [classes, setClasses] = useState<SetupOption[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const gen = useRef(0);
  useEffect(() => () => { gen.current++; }, []);

  const load = useCallback((s: number | null, b: number | null) => {
    const g = ++gen.current;
    setLoading(true); setError(""); setLoaded(null);
    api.onboarding.getCatalogue(s ?? undefined, b ?? undefined).then((cat) => {
      if (g !== gen.current) return;
      setStates(cat.states ?? []);
      setBoards(s != null ? cat.boards ?? [] : []);
      setClasses(s != null && b != null ? cat.classes ?? [] : []);
      setLoaded(`${s ?? ""}-${b ?? ""}`);
    }).catch((e) => {
      if (g !== gen.current) return;
      setError(errorText(e, "We could not load the available curriculum."));
    }).finally(() => { if (g === gen.current) setLoading(false); });
  }, []);

  const toggle = () => {
    if (open) { gen.current++; setOpen(false); setLoading(false); return; }
    setOpen(true); setStateId(null); setBoardId(null); setBoards([]); setClasses([]);
    load(null, null);
  };

  const key = `${stateId ?? ""}-${boardId ?? ""}`;
  const ready = loaded === key && !loading && !error;
  const readyClasses = classes.filter((x) => (x.ready_count ?? 0) > 0);

  return (
    <Collapsible testID="explore-curricula-toggle" open={open} onToggle={toggle}
      title={compact ? "Explore available curriculum" : "Explore Available States, Boards & Classes"}>
      <Text style={[st.copy, { color: c.muted }]}>
        Counts reflect material marked ready in the catalogue. A request is not a promise of availability or timing.
      </Text>
      {error ? (
        <Notice tone="error" text={error}>
          <View style={st.row}>
            <Btn testID="explore-retry" variant="ghost" label="Retry" onPress={() => load(stateId, boardId)} />
            <Btn testID="explore-cancel" variant="quiet" label="Cancel" onPress={toggle} />
          </View>
        </Notice>
      ) : null}
      {loading ? <Loading text="Loading choices…" /> : null}
      {states.length > 0 || stateId != null ? (
        <SetupSelect label="State or region" placeholder="Select a state or region" items={states} selectedId={stateId} searchable
          disabled={loading}
          onSelect={(i) => { setStateId(i.id); setBoardId(null); setBoards([]); setClasses([]); load(i.id, null); }} />
      ) : ready ? <Text style={[st.copy, { color: c.muted }]}>No states are available right now.</Text> : null}
      {stateId != null && (ready || boardId != null) ? (
        boards.length || boardId != null ? (
          <SetupSelect label="Education board" placeholder="Select a board" selectedId={boardId} disabled={loading}
            items={boards.map((b) => ({ id: b.id, name: `${b.name} [${b.ready_count ?? 0}] ready` }))}
            onSelect={(i) => { setBoardId(i.id); setClasses([]); load(stateId, i.id); }} />
        ) : <Text style={[st.copy, { color: c.muted }]}>Material for this state is currently unavailable.</Text>
      ) : null}
      {boardId != null && ready ? (
        readyClasses.length ? (
          <View style={st.chips} accessibilityLabel="Ready classes">
            {readyClasses.map((x) => (
              <View key={x.id} style={[st.chip, { backgroundColor: c.chipBg }]}>
                <Text style={{ color: c.chipText, fontWeight: "600", fontSize: 13 }}>{x.name}</Text>
                <Text style={{ color: c.muted, fontSize: 12 }}>{x.ready_count} ready</Text>
              </View>
            ))}
          </View>
        ) : <Text style={[st.copy, { color: c.muted }]}>Material for this board is currently unavailable.</Text>
      ) : null}
      {!error ? <Btn testID="explore-close" variant="quiet" label="Cancel" onPress={toggle} /> : null}
    </Collapsible>
  );
}

const st = StyleSheet.create({
  copy: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, flexDirection: "row", gap: 6, alignItems: "center" },
});
