import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Box,
  Cpu,
  GripVertical,
  MapPin,
  Plus,
  Route,
  Trash2,
} from 'lucide-react';
import { FIXED_STATION_UR_REACH, KITTING_RECIPES } from '../sandbox/presets';
import {
  FlowStep,
  FlowStepAction,
  KittingFault,
  KittingOrder,
  SandboxProject,
  SelectionTarget,
  SimulationFrame,
  SimulationMode,
} from '../sandbox/types';

interface SandboxInspectorProps {
  project: SandboxProject;
  sim: SimulationFrame;
  mode: SimulationMode;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onUpdateProject: (updater: (prev: SandboxProject) => SandboxProject) => void;
  onDeleteSelected: () => void;
  onHighlightStepAsset: (stepId: string, target: SelectionTarget) => void;
  onChangeKittingOptions?: (patch: { order?: KittingOrder; fault?: KittingFault }) => void;
}

const ACTION_GROUPS: { title: string; actions: [FlowStepAction, string][] }[] = [
  {
    title: 'รถ AMR (เคลื่อนที่)',
    actions: [
      ['move', 'รถ AMR วิ่งตามเส้นทาง'],
      ['convoy-move', 'รถ AMR เดินขบวนตามกัน'],
    ],
  },
  {
    title: 'แขนกล UR (หยิบ / วาง / ส่งของ)',
    actions: [
      ['ur-load', 'UR ตั้งโต๊ะ หยิบจากสถานีวางขึ้นรถ AMR'],
      ['ur-unload', 'UR ตั้งโต๊ะ ยกจากรถ AMR ลงสถานี'],
      ['pick-station', 'AMR+UR หยิบจากสถานีขึ้นรถตัวเอง'],
      ['transfer-amr', 'AMR+UR ส่งของให้รถ AMR อีกคัน'],
    ],
  },
  {
    title: 'เซนเซอร์ & กล้อง (ตรวจจับ / ยืนยัน)',
    actions: [
      ['sensor-check', 'เซนเซอร์ตรวจจับ / ยืนยันสถานะ'],
      ['qc-inspect', 'กล้องตรวจงาน / QC'],
    ],
  },
  {
    title: 'หยุดรอ / เฉพาะผัง',
    actions: [
      ['wait', 'จอดรอ / รอคิวตามเวลา'],
      ['ur-kit', 'UR ตั้งโต๊ะ จัดชิ้นส่วนลงถาด (ผัง Kitting)'],
    ],
  },
];

type StepField = 'robotId' | 'targetRobotId' | 'urId' | 'cameraAssetId' | 'sensorAssetId' | 'stationId' | 'objectId' | 'routeId';
type EntityType = NonNullable<SelectionTarget>['type'];
const FIELD_TYPE: Record<StepField, EntityType> = {
  robotId: 'robot',
  targetRobotId: 'robot',
  urId: 'ur',
  cameraAssetId: 'asset',
  sensorAssetId: 'asset',
  stationId: 'station',
  objectId: 'object',
  routeId: 'route',
};
export const SandboxInspector: React.FC<SandboxInspectorProps> = ({
  project,
  sim,
  mode,
  selection,
  onSelect,
  onUpdateProject,
  onDeleteSelected,
  onHighlightStepAsset,
  onChangeKittingOptions,
}) => {
  const [tab, setTab] = useState<'inspector' | 'flow' | 'routes'>('flow');

  const flowPanel = React.useRef<HTMLDivElement | null>(null);
  const stepDrag = React.useRef<{ id: string; pointer: number; startY: number; y: number; x: number; frame: number | null } | null>(null);
  const [draggingStepId, setDraggingStepId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<{ id: string; after: boolean } | null>(null);
  const [justAddedStepId, setJustAddedStepId] = useState<string | null>(null);

  React.useEffect(() => () => {
    if (stepDrag.current?.frame != null) cancelAnimationFrame(stepDrag.current.frame);
  }, []);

  React.useEffect(() => {
    if (!justAddedStepId) return;
    requestAnimationFrame(() => {
      const card = flowPanel.current?.querySelector<HTMLElement>(`[data-flow-step="${justAddedStepId}"]`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const timer = window.setTimeout(() => {
      setJustAddedStepId((prev) => (prev === justAddedStepId ? null : prev));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [justAddedStepId]);

  // Auto-switch to inspector when user clicks something on the canvas
  React.useEffect(() => {
    if (selection) setTab('inspector');
  }, [selection]);

  const addNewStep = () => {
    const firstRobot = project.robots[0]?.id;
    const firstRoute = project.routes[0]?.id;
    const newStep: FlowStep = {
      id: `step-${Date.now()}`,
      title: 'ขั้นตอนใหม่',
      action: 'move',
      duration: 5,
      robotId: firstRobot,
      routeId: firstRoute,
      reverseRoute: false,
    };
    onUpdateProject((prev) => ({ ...prev, steps: [...prev.steps, newStep] }));
    setJustAddedStepId(newStep.id);
    onHighlightStepAsset(newStep.id, null);
  };

  const updateStep = (stepId: string, patch: Partial<FlowStep>) => {
    onUpdateProject((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    }));
  };

  const deleteStep = (stepId: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      steps: prev.steps.filter((s) => s.id !== stepId),
    }));
  };

  const reorderStep = (sourceId: string, targetId: string, after: boolean) => {
    if (sourceId === targetId) return;
    onUpdateProject((prev) => {
      const source = prev.steps.find((step) => step.id === sourceId);
      const remaining = prev.steps.filter((step) => step.id !== sourceId);
      const targetIndex = remaining.findIndex((step) => step.id === targetId);
      if (!source || targetIndex === -1) return prev;
      remaining.splice(targetIndex + Number(after), 0, source);
      return { ...prev, steps: remaining };
    });
  };

  const dropAt = (x: number, y: number, sourceId: string) => {
    const card = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-flow-step]');
    const id = card?.dataset.flowStep;
    if (!card || !id || id === sourceId) return null;
    const bounds = card.getBoundingClientRect();
    return { id, after: y >= bounds.top + bounds.height / 2 };
  };

  const trackStepDrag = () => {
    const drag = stepDrag.current;
    const panel = flowPanel.current;
    if (!drag || !panel) return;
    const { top, bottom, left, right } = panel.getBoundingClientRect();
    if (drag.x >= left && drag.x <= right) {
      if (drag.y < top + 36 && drag.y >= top - 20) panel.scrollTop -= 15;
      if (drag.y > bottom - 36 && drag.y <= bottom + 20) panel.scrollTop += 15;
    }
    const target = dropAt(drag.x, drag.y, drag.id);
    setDropPosition((previous) => previous?.id === target?.id && previous?.after === target?.after ? previous : target);
    drag.frame = requestAnimationFrame(trackStepDrag);
  };

  const finishStepDrag = (event: React.PointerEvent<HTMLElement>, dropped: boolean) => {
    const drag = stepDrag.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drag.frame !== null) {
      cancelAnimationFrame(drag.frame);
    }
    if (dropped && (drag.frame !== null || Math.abs(event.clientY - drag.startY) > 5)) {
      const target = dropAt(event.clientX, event.clientY, drag.id);
      if (target) reorderStep(drag.id, target.id, target.after);
    }
    stepDrag.current = null;
    setDraggingStepId(null);
    setDropPosition(null);
  };

  const renderStepFields = (step: FlowStep) => {
    const robots = project.robots;
    const mobileArms = robots.filter((robot) => robot.kind === 'amr-ur');
    const stations = project.stations.map((station) => {
      const codeLabel = `สถานี ${station.code}`;
      const trimmed = station.name.trim();
      const label =
        trimmed && trimmed !== codeLabel && trimmed !== station.code
          ? `${codeLabel} · ${trimmed}`
          : codeLabel;
      return { id: station.id, name: label };
    });
    const cameras = project.assets.filter((asset) => asset.kind === 'camera');
    const sensors = project.assets.filter((asset) => asset.kind === 'sensor' || asset.kind === 'wise');
    const kitting = project.kitting?.enabled ? project.kitting : undefined;
    const configuredTray = project.objects.find((object) => object.id === kitting?.trayObjectId);
    const configuredFeed = stations.find((station) => station.id === kitting?.feedStationId);
    const configuredStation = stations.find((station) => station.id === kitting?.trayStationId);
    const choose = (
      field: StepField, label: string, options: { id: string; name: string }[], fallback?: string
    ) => {
      const value = step[field] || fallback || '';
      return (
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
          {label}
          <select
            value={value}
            onFocus={() => onHighlightStepAsset(step.id, value ? { type: FIELD_TYPE[field], id: value } : null)}
            onChange={(event) => {
              const id = event.target.value;
              const patch: Partial<FlowStep> = { [field]: id };
              if (step.action === 'transfer-amr' && field === 'robotId' && step.targetRobotId === id) {
                patch.targetRobotId = '';
              }
              updateStep(step.id, patch);
              onHighlightStepAsset(step.id, id ? { type: FIELD_TYPE[field], id } : null);
            }}
            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
          >
            <option value="">— เลือก —</option>
            {value && !options.some((item) => item.id === value) && (
              <option value={value} disabled>อุปกรณ์เดิมใช้กับคำสั่งนี้ไม่ได้</option>
            )}
            {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      );
    };
    const route = choose('routeId', 'เส้นทาง', project.routes);
    const reverse = (
      <label className="col-span-2 flex items-center gap-2 text-[11px] text-slate-300">
        <input type="checkbox" checked={Boolean(step.reverseRoute)}
          onChange={(event) => updateStep(step.id, { reverseRoute: event.target.checked })} />
        วิ่งย้อนทิศเส้นทาง
      </label>
    );
    const cargo = choose('objectId', 'ของที่จะยก', project.objects);
    switch (step.action) {
      case 'move':
        return <>{choose('robotId', 'รถ AMR ที่วิ่ง', robots)}{route}{reverse}</>;
      case 'convoy-move': {
        const rawIds = step.convoyRobotIds?.length
          ? step.convoyRobotIds
          : [step.robotId, step.targetRobotId].filter((id): id is string => Boolean(id));
        const ids = Array.from(new Set(rawIds)).filter((id) => robots.some((r) => r.id === id)).slice(0, 3);
        const maxCount = Math.min(3, Math.max(2, robots.length));
        const count = Math.max(2, Math.min(maxCount, ids.length || 2));
        const slots = Array.from({ length: count }, (_, i) => ids[i] ?? '');

        const setConvoyCount = (nextCount: number) => {
          const clamped = Math.max(2, Math.min(maxCount, nextCount));
          const next = [...ids].slice(0, clamped);
          while (next.length < clamped) {
            const unused = robots.find((r) => !next.includes(r.id));
            if (!unused) break;
            next.push(unused.id);
          }
          updateStep(step.id, { convoyRobotIds: next });
        };

        return <>
          <div className="col-span-2 flex items-center justify-between rounded border border-slate-800 bg-slate-950/70 px-2 py-1.5">
            <span className="text-[11px] text-slate-300 font-medium">จำนวนรถในขบวน (2–3 คัน)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={count <= 2}
                onClick={() => setConvoyCount(count - 1)}
                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-100 font-bold"
                title="ลดจำนวนรถ"
              >
                −
              </button>
              <span className="min-w-[44px] text-center text-xs font-bold text-sky-300">
                {count} คัน
              </span>
              <button
                type="button"
                disabled={count >= maxCount || robots.length < 3}
                onClick={() => setConvoyCount(count + 1)}
                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-100 font-bold"
                title={robots.length < 3 ? 'ต้องมีรถ AMR อย่างน้อย 3 คันบนผัง' : 'เพิ่มจำนวนรถ (สูงสุด 3 คัน)'}
              >
                +
              </button>
            </div>
          </div>
          {slots.map((slotId, index) => {
            const label = index === 0 ? 'คันที่ 1 (รถนำ)' : `คันที่ ${index + 1} (ตามติด)`;
            return (
              <label key={index} className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
                {label}
                <select
                  value={slotId}
                  onFocus={() => onHighlightStepAsset(step.id, slotId ? { type: 'robot', id: slotId } : null)}
                  onChange={(event) => {
                    const id = event.target.value;
                    const next = [...slots];
                    next[index] = id;
                    updateStep(step.id, { convoyRobotIds: Array.from(new Set(next.filter(Boolean))) });
                    onHighlightStepAsset(step.id, id ? { type: 'robot', id } : null);
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="">— เลือก —</option>
                  {robots
                    .filter((robot) => !slots.includes(robot.id) || robot.id === slotId)
                    .map((robot) => (
                      <option key={robot.id} value={robot.id}>{robot.name}</option>
                    ))}
                </select>
              </label>
            );
          })}
          {route}
          <label className="col-span-2 flex items-center gap-2 text-[11px] text-slate-300">
            ระยะห่าง {step.convoySpacing ?? 24} px
            <input type="range" min={16} max={48} step={2} value={step.convoySpacing ?? 24}
              onChange={(event) => updateStep(step.id, { convoySpacing: Number(event.target.value) })} />
          </label>
          {reverse}
        </>;
      }
      case 'pick-station':
        return <>{choose('robotId', 'รถที่มีแขน UR', mobileArms)}{choose('stationId', 'สถานีต้นทาง', stations)}{cargo}</>;
      case 'transfer-amr':
        return <>{choose('robotId', 'รถต้นทางที่มีแขน UR', mobileArms)}{choose('targetRobotId', 'รถ AMR ที่รับของ', robots.filter((robot) => robot.id !== step.robotId))}{cargo}</>;
      case 'ur-load': {
        const urMeta = project.stationURs.find((u) => u.id === step.urId);
        const rMeta = project.robots.find((r) => r.id === step.robotId);
        const oMeta = project.objects.find((o) => o.id === step.objectId);
        const sMeta = project.stations.find((s) => s.id === step.stationId);
        const pickPt = oMeta
          ? (oMeta.initialStationId ? project.stations.find((s) => s.id === oMeta.initialStationId) ?? oMeta : oMeta)
          : sMeta;
        const warnings: string[] = [];
        if (urMeta && pickPt) {
          const d = Math.hypot(pickPt.x - urMeta.x, pickPt.y - urMeta.y);
          if (d > FIXED_STATION_UR_REACH) {
            warnings.push(`จุดหยิบอยู่นอกระยะยืด (${Math.round(d)} > ${FIXED_STATION_UR_REACH} px)`);
          }
        }
        if (urMeta && rMeta) {
          const d = Math.hypot(rMeta.x - urMeta.x, rMeta.y - urMeta.y);
          if (d > FIXED_STATION_UR_REACH) {
            warnings.push(`รถ ${rMeta.name} อยู่นอกระยะยืด (${Math.round(d)} > ${FIXED_STATION_UR_REACH} px)`);
          }
        }
        return (
          <>
            {choose('urId', 'แขน UR ตั้งโต๊ะ', project.stationURs)}
            {choose('objectId', 'ของที่จะหยิบ', project.objects)}
            {choose('robotId', 'วางขึ้นรถ AMR', robots)}
            {choose('stationId', 'สถานีต้นทาง (ถ้ามี)', stations)}
            {warnings.length > 0 && (
              <div className="col-span-2 rounded border border-rose-500/70 bg-rose-950/70 px-2 py-1.5 text-[10.5px] font-semibold text-rose-200">
                ⚠ ระยะยืดไม่ถึง: {warnings.join(' · ')}
              </div>
            )}
          </>
        );
      }
      case 'ur-unload': {
        const urMeta = project.stationURs.find((u) => u.id === step.urId);
        const rMeta = project.robots.find((r) => r.id === step.robotId);
        const sMeta = project.stations.find((s) => s.id === step.stationId);
        const warnings: string[] = [];
        if (urMeta && rMeta) {
          const d = Math.hypot(rMeta.x - urMeta.x, rMeta.y - urMeta.y);
          if (d > FIXED_STATION_UR_REACH) {
            warnings.push(`รถ ${rMeta.name} อยู่นอกระยะยืด (${Math.round(d)} > ${FIXED_STATION_UR_REACH} px)`);
          }
        }
        if (urMeta && sMeta) {
          const d = Math.hypot(sMeta.x - urMeta.x, sMeta.y - urMeta.y);
          if (d > FIXED_STATION_UR_REACH) {
            warnings.push(`สถานี ${sMeta.code} อยู่นอกระยะยืด (${Math.round(d)} > ${FIXED_STATION_UR_REACH} px)`);
          }
        }
        return (
          <>
            {choose('urId', 'แขน UR ตั้งโต๊ะ', project.stationURs)}
            {choose('robotId', 'รถ AMR ที่บรรทุก', robots)}
            {choose('stationId', 'วางลงสถานี', stations)}
            {cargo}
            {warnings.length > 0 && (
              <div className="col-span-2 rounded border border-rose-500/70 bg-rose-950/70 px-2 py-1.5 text-[10.5px] font-semibold text-rose-200">
                ⚠ ระยะยืดไม่ถึง: {warnings.join(' · ')}
              </div>
            )}
          </>
        );
      }
      case 'sensor-check': {
        const passVal = step.sensorPass !== false;
        return (
          <>
            {choose('sensorAssetId', 'เซนเซอร์ / WISE', sensors)}
            {choose('robotId', 'รถ AMR ที่รอ (ถ้ามี)', robots)}
            <div className="col-span-2 flex items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-slate-400 shrink-0">ผลจำลอง:</span>
              <button
                type="button"
                onClick={() => updateStep(step.id, { sensorPass: true })}
                className={`flex-1 py-1 rounded border text-[10px] font-semibold transition ${
                  passVal
                    ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ผ่าน — ไปต่อ
              </button>
              <button
                type="button"
                onClick={() => updateStep(step.id, { sensorPass: false })}
                className={`flex-1 py-1 rounded border text-[10px] font-semibold transition ${
                  !passVal
                    ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ไม่ผ่าน — ค้างรอ
              </button>
            </div>
          </>
        );
      }
      case 'ur-kit':
        if (!kitting || !configuredTray || !configuredFeed || !configuredStation) {
          return <p className="col-span-2 text-xs text-amber-300">ใช้ได้กับผังที่เปิดโหมดจัดชุด Kitting เท่านั้น</p>;
        }
        return <>
          {choose('urId', 'แขน UR ที่จัดชุด', project.stationURs, kitting.urId)}
          <p className="self-end text-[11px] text-slate-300">{configuredFeed.name} → {configuredStation.name}<br />ถาดจัดชุด: {configuredTray.name}</p>
        </>;
      case 'qc-inspect': {
        if (kitting && configuredTray) {
          return <>
            {choose('cameraAssetId', 'กล้องที่ใช้ตรวจ', cameras, kitting.cameraAssetId)}
            <p className="self-end text-[11px] text-slate-300">ถาดที่ตรวจ: {configuredTray.name}</p>
          </>;
        }
        const passVal = step.qcPass !== false;
        return (
          <>
            {choose('cameraAssetId', 'กล้องที่ใช้ตรวจ', cameras)}
            {choose('stationId', 'จุดที่ตรวจ (ถ้ามี)', stations)}
            <div className="col-span-2 flex items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-slate-400 shrink-0">ผลจำลอง:</span>
              <button
                type="button"
                onClick={() => updateStep(step.id, { qcPass: true })}
                className={`flex-1 py-1 rounded border text-[10px] font-semibold transition ${
                  passVal
                    ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ผ่าน — ไปต่อ
              </button>
              <button
                type="button"
                onClick={() => updateStep(step.id, { qcPass: false })}
                className={`flex-1 py-1 rounded border text-[10px] font-semibold transition ${
                  !passVal
                    ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ไม่ผ่าน — ค้างรอ
              </button>
            </div>
          </>
        );
      }
      case 'wait':
        return choose('robotId', 'รถ AMR ที่รอ (ถ้ามี)', robots);
    }
  };

  const renderInspectorBody = () => {
    if (!selection) {
      return (
        <div className="p-4 text-xs text-slate-400 space-y-3">
          <p className="text-slate-200 font-semibold">คลิกเลือกวัตถุหรือเส้นทางบนผังเพื่อแก้ไข</p>
          <p>
            • ลากสถานี (A, B, C, D...), AMR, UR ตั้งโต๊ะ หรือ Object บนผังได้อิสระตอนหยุดเล่น (Pause)
          </p>
          <p>• คลิกที่เส้นประเพื่อเลือกเส้นทางและลากปรับจุดเลี้ยว (Waypoints) ได้โดยตรง</p>
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-300">สรุปองค์ประกอบในผังตอนนี้</div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                สถานี: <span className="text-emerald-400 font-bold">{project.stations.length}</span>
              </div>
              <div className="bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                AMR: <span className="text-orange-400 font-bold">{project.robots.length}</span>
              </div>
              <div className="bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                UR ตั้งโต๊ะ: <span className="text-sky-400 font-bold">{project.stationURs.length}</span>
              </div>
              <div className="bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                เส้นทาง: <span className="text-purple-400 font-bold">{project.routes.length}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (selection.type === 'station') {
      const st = project.stations.find((s) => s.id === selection.id);
      if (!st) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" /> สถานี / จุดมาร์ค
            </span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
              title="ลบจุดนี้"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">รหัสจุด (A-Z)</label>
              <input
                value={st.code}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    stations: p.stations.map((x) =>
                      x.id === st.id ? { ...x, code: e.target.value.slice(0, 4) } : x
                    ),
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 font-bold"
              />
            </div>
            <div className="col-span-2">
              <label className="text-[10px] text-slate-400">ชื่อจุด</label>
              <input
                value={st.name}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    stations: p.stations.map((x) =>
                      x.id === st.id ? { ...x, name: e.target.value } : x
                    ),
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">ประเภทจุด</label>
              <select
                value={st.kind}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    stations: p.stations.map((x) =>
                      x.id === st.id ? { ...x, kind: e.target.value as typeof st.kind } : x
                    ),
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
              >
                <option value="station">สถานีหลัก (Station)</option>
                <option value="buffer">จุดพัก / Buffer</option>
                <option value="wait">จุดรอคิว (Wait)</option>
                <option value="charge">จุดชาร์จ (Charge)</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400">สีประจำจุด</label>
              <input
                type="color"
                value={st.color}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    stations: p.stations.map((x) =>
                      x.id === st.id ? { ...x, color: e.target.value } : x
                    ),
                  }))
                }
                className="w-full h-7 mt-0.5 rounded bg-slate-900 border border-slate-700 cursor-pointer"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-400">
            <div>X: {st.x}</div>
            <div>Y: {st.y}</div>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">โน้ต / ข้อคิดเห็น (แชร์กับเพื่อน)</label>
            <textarea
              rows={3}
              value={st.note ?? ''}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  stations: p.stations.map((x) =>
                    x.id === st.id ? { ...x, note: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200"
              placeholder="จดข้อสังเกต เช่น ระยะเอื้อมหรือทางเดิน..."
            />
          </div>
        </div>
      );
    }

    if (selection.type === 'robot') {
      const r = project.robots.find((x) => x.id === selection.id);
      if (!r) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-orange-400" /> หุ่นยนต์ AMR
            </span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">ชื่อรถ (เช่น M1, M2)</label>
              <input
                value={r.name}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    robots: p.robots.map((x) =>
                      x.id === r.id ? { ...x, name: e.target.value } : x
                    ),
                  }))
                }
                className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100 font-bold"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">สีแถบแยกคัน</label>
              <input
                type="color"
                value={r.color}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    robots: p.robots.map((x) =>
                      x.id === r.id ? { ...x, color: e.target.value } : x
                    ),
                  }))
                }
                className="w-full h-7 mt-0.5 rounded bg-slate-900 border border-slate-700 cursor-pointer"
              />
            </div>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">รูปแบบหุ่น</label>
            <select
              value={r.kind}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  robots: p.robots.map((x) =>
                    x.id === r.id ? { ...x, kind: e.target.value as typeof r.kind } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            >
              <option value="amr">AMR ขนส่งทั่วไป (แบก Object บนหลัง)</option>
              <option value="amr-ur">AMR ติดแขน UR บนหัว (Mobile UR)</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">
              มุมหันหัวรถ ({Math.round((r.angle * 180) / Math.PI)}°)
            </label>
            <input
              type="range"
              min={-180}
              max={180}
              step={15}
              value={Math.round((r.angle * 180) / Math.PI)}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  robots: p.robots.map((x) =>
                    x.id === r.id ? { ...x, angle: (Number(e.target.value) * Math.PI) / 180 } : x
                  ),
                }))
              }
              className="w-full accent-orange-400"
            />
          </div>
          {r.kind === 'amr-ur' && (
            <div>
              <label className="text-[10px] text-slate-400">รัศมีระยะเอื้อม UR ({r.urReach ?? 38}px)</label>
              <input
                type="range"
                min={20}
                max={75}
                value={r.urReach ?? 38}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    robots: p.robots.map((x) =>
                      x.id === r.id ? { ...x, urReach: Number(e.target.value) } : x
                    ),
                  }))
                }
                className="w-full accent-emerald-400"
              />
            </div>
          )}
          <div>
            <label className="text-[10px] text-slate-400">โน้ต</label>
            <textarea
              rows={2}
              value={r.note ?? ''}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  robots: p.robots.map((x) =>
                    x.id === r.id ? { ...x, note: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200"
            />
          </div>
        </div>
      );
    }

    if (selection.type === 'ur') {
      const ur = project.stationURs.find((u) => u.id === selection.id);
      if (!ur) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100">🦾 แขน UR ตั้งโต๊ะ</span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">ชื่อแขน UR</label>
            <input
              value={ur.name}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  stationURs: p.stationURs.map((x) =>
                    x.id === ur.id ? { ...x, name: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            />
          </div>
          <div className="rounded border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-[11px] text-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">ระยะยืดสูงสุด (คงที่)</span>
              <span className="font-mono font-bold text-sky-300">{FIXED_STATION_UR_REACH} px</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-400">
              ล็อกตามสเกลแขน UR ในผัง 2D — หากรถหรือของอยู่นอกวงกลมนี้จะแจ้งเตือนสีแดง
            </p>
          </div>
        </div>
      );
    }

    if (selection.type === 'object') {
      const obj = project.objects.find((o) => o.id === selection.id);
      if (!obj) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5 text-amber-400" /> Object / ตะกร้า
            </span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">ชื่อชิ้นงาน / ตะกร้า</label>
            <input
              value={obj.name}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  objects: p.objects.map((x) =>
                    x.id === obj.id ? { ...x, name: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">สถานีตั้งต้น (เริ่มวางที่จุดไหน)</label>
            <select
              value={obj.initialStationId ?? ''}
              onChange={(e) => {
                const sid = e.target.value || undefined;
                const st = project.stations.find((s) => s.id === sid);
                onUpdateProject((p) => ({
                  ...p,
                  objects: p.objects.map((x) =>
                    x.id === obj.id
                      ? {
                          ...x,
                          initialStationId: sid,
                          x: st ? st.x : x.x,
                          y: st ? st.y : x.y,
                        }
                      : x
                  ),
                }));
              }}
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            >
              <option value="">วางอิสระบนผัง</option>
              {project.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  สถานี {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      );
    }

    if (selection.type === 'asset') {
      const asset = project.assets.find((a) => a.id === selection.id);
      if (!asset) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" /> อุปกรณ์ IIoT
            </span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">ชื่ออุปกรณ์</label>
            <input
              value={asset.name}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  assets: p.assets.map((x) =>
                    x.id === asset.id ? { ...x, name: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            />
          </div>
          {asset.kind === 'camera' && (
            <>
              <div>
                <label className="text-[10px] text-slate-400">
                  ทิศทางกล้อง ({Math.round((asset.angle * 180) / Math.PI)}°)
                </label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={Math.round((asset.angle * 180) / Math.PI)}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      assets: p.assets.map((x) =>
                        x.id === asset.id
                          ? { ...x, angle: (Number(e.target.value) * Math.PI) / 180 }
                          : x
                      ),
                    }))
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">ระยะมอง FOV ({asset.fovRange ?? 55}px)</label>
                <input
                  type="range"
                  min={25}
                  max={130}
                  value={asset.fovRange ?? 55}
                  onChange={(e) =>
                    onUpdateProject((p) => ({
                      ...p,
                      assets: p.assets.map((x) =>
                        x.id === asset.id ? { ...x, fovRange: Number(e.target.value) } : x
                      ),
                    }))
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            </>
          )}
        </div>
      );
    }

    if (selection.type === 'route') {
      const rt = project.routes.find((x) => x.id === selection.id);
      if (!rt) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5 text-purple-400" /> เส้นทางวิ่ง AMR
            </span>
            <button
              onClick={onDeleteSelected}
              className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">ชื่อเส้นทาง</label>
            <input
              value={rt.name}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  routes: p.routes.map((x) =>
                    x.id === rt.id ? { ...x, name: e.target.value } : x
                  ),
                }))
              }
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">ผูกกับหุ่น AMR คันไหน (ใช้ในโหมด B)</label>
            <select
              value={rt.robotId}
              onChange={(e) => {
                const rid = e.target.value;
                const rob = project.robots.find((rb) => rb.id === rid);
                onUpdateProject((p) => ({
                  ...p,
                  routes: p.routes.map((x) =>
                    x.id === rt.id ? { ...x, robotId: rid, color: rob?.color ?? x.color } : x
                  ),
                }));
              }}
              className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-100"
            >
              {project.robots.map((rb) => (
                <option key={rb.id} value={rb.id}>
                  {rb.name} ({rb.kind === 'amr-ur' ? 'AMR+UR' : 'AMR'})
                </option>
              ))}
            </select>
          </div>
          <div className="text-[11px] text-slate-400">
            จุดเลี้ยวทั้งหมด: <span className="text-slate-200 font-bold">{rt.points.length} จุด</span>
            <div className="mt-1 text-[10px]">
              ลากจุดวงกลมสีขาวบนเส้นทางในผังเพื่อดัดแนววิ่งได้ทันที
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <aside className="w-80 bg-slate-950 border-l border-slate-800 flex flex-col min-h-0">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800 text-[11px] font-semibold">
        <button
          onClick={() => setTab('flow')}
          className={`py-2.5 border-b-2 transition ${
            tab === 'flow'
              ? 'border-sky-400 text-sky-300 bg-slate-900/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          ลำดับ Flow ({project.steps.length})
        </button>
        <button
          onClick={() => setTab('routes')}
          className={`py-2.5 border-b-2 transition ${
            tab === 'routes'
              ? 'border-purple-400 text-purple-300 bg-slate-900/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          เส้นทาง ({project.routes.length})
        </button>
        <button
          onClick={() => setTab('inspector')}
          className={`py-2.5 border-b-2 transition ${
            tab === 'inspector'
              ? 'border-emerald-400 text-emerald-300 bg-slate-900/70'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          คุณสมบัติ
        </button>
      </div>

      {/* Tab Body */}
      <div ref={flowPanel} className="flex-1 overflow-y-auto">
        {tab === 'inspector' && renderInspectorBody()}

        {tab === 'routes' && (
          <div className="p-3 space-y-2 text-xs">
            <div className="text-[11px] text-slate-400 mb-2">
              คลิกเครื่องมือ <strong className="text-blue-400">“วาดเส้นทาง”</strong> ด้านซ้ายเพื่อสร้างเส้นวิ่งใหม่ หรือคลิกเส้นด้านล่างเพื่อแก้ไขจุดเลี้ยว
            </div>
            {project.routes.length === 0 && (
              <div className="p-4 text-center text-slate-500 border border-dashed border-slate-800 rounded-lg">
                ยังไม่มีเส้นทางวิ่ง AMR
              </div>
            )}
            {project.routes.map((rt) => {
              const rob = project.robots.find((r) => r.id === rt.robotId);
              const isSel = selection?.type === 'route' && selection.id === rt.id;
              return (
                <div
                  key={rt.id}
                  onClick={() => onSelect({ type: 'route', id: rt.id })}
                  className={`p-2.5 rounded-lg border cursor-pointer transition ${
                    isSel
                      ? 'bg-slate-800 border-purple-400'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-100 flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: rt.color }}
                      />
                      {rt.name}
                    </span>
                    <span className="text-[10px] text-slate-400">{rt.points.length} จุด</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    หุ่นที่ใช้: {rob?.name ?? 'ยังไม่ระบุ'}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'flow' && (
          <div className="p-3 space-y-2.5 text-xs">
            {mode === 'modeB' && (
              <div className="p-2.5 rounded-lg bg-amber-950/50 border border-amber-600/50 text-amber-200 text-[11px]">
                ตอนนี้กำลังเปิด <strong>โหมด B (Quick Route Loop)</strong> — หุ่นทุกคันจะวิ่งวนตามเส้นทางที่วาดไว้อัตโนมัติ สลับไป <strong>โหมด A</strong> ด้านบนเพื่อเล่นตามลำดับ Step ด้านล่าง
              </div>
            )}

            {/* Kitting Order A/B + Fault Missing S3 Panel (visible when Kitting preset is active) */}
            {project.kitting?.enabled && (
              <div className="p-2.5 rounded-lg bg-slate-900 border border-sky-500/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-300 text-[11px]">
                    ชุดจัดถาด A/B &amp; ตรวจ QC (จำลอง)
                  </span>
                  {sim.kitting && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        sim.kitting.qcStatus === 'pass'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                          : sim.kitting.qcStatus === 'hold'
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-500/60'
                          : sim.kitting.qcStatus === 'inspecting'
                          ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {sim.kitting.qcBadgeText}
                    </span>
                  )}
                </div>

                {/* Order A / B selector */}
                <div className="grid grid-cols-2 gap-1.5">
                  {(['A', 'B'] as const).map((ord) => {
                    const active = project.kitting?.order === ord;
                    return (
                      <button
                        key={ord}
                        type="button"
                        onClick={() => onChangeKittingOptions?.({ order: ord })}
                        className={`px-2 py-1.5 rounded-md border text-left transition ${
                          active
                            ? 'bg-sky-600/30 border-sky-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="font-bold text-[11px]">ออเดอร์ {ord}</div>
                        <div className="text-[9.5px] opacity-85">
                          {ord === 'A' ? 'S1 แหวน · S2 บล็อก · S3 แหวน' : 'S1 บล็อก · S2 แหวน · S3 บล็อก'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Fault test toggle: ปกติ / ขาด S3 */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeKittingOptions?.({ fault: 'none' })}
                    className={`py-1 rounded-md border font-semibold transition ${
                      project.kitting.fault === 'none'
                        ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ปกติ (ครบ 3 ช่อง)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeKittingOptions?.({ fault: 'missingS3' })}
                    className={`py-1 rounded-md border font-semibold transition ${
                      project.kitting.fault === 'missingS3'
                        ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ทดสอบ: ขาด S3
                  </button>
                </div>

                {/* Live S1-S3 slot readout */}
                {sim.kitting && (
                  <div className="pt-1 border-t border-slate-800 space-y-1">
                    <div className="text-[10px] text-slate-400">
                      สูตร: {KITTING_RECIPES[sim.kitting.order].label}
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[10px] text-center">
                      {(['S1', 'S2', 'S3'] as const).map((slotId) => {
                        const actual = sim.kitting!.actualSlots[slotId];
                        const isMiss =
                          sim.kitting!.qcStatus === 'hold' &&
                          sim.kitting!.missingSlots.includes(slotId);
                        return (
                          <div
                            key={slotId}
                            className={`px-1.5 py-1 rounded border ${
                              isMiss
                                ? 'bg-rose-950/60 border-rose-500 text-rose-200'
                                : actual
                                ? 'bg-slate-950 border-slate-700 text-slate-100'
                                : 'bg-slate-950/60 border-slate-800 text-slate-500'
                            }`}
                          >
                            <div className="font-mono text-[9px] text-slate-400">{slotId}</div>
                            <div className="font-bold">
                              {actual === 'ring' ? '◯ แหวน' : actual === 'block' ? '▢ บล็อก' : 'ว่าง'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {sim.kitting.qcReason && (
                      <div
                        className={`text-[10px] px-2 py-1 rounded ${
                          sim.kitting.qcStatus === 'hold'
                            ? 'bg-rose-950/60 text-rose-200 border border-rose-800'
                            : 'bg-emerald-950/50 text-emerald-200 border border-emerald-800/70'
                        }`}
                      >
                        {sim.kitting.qcReason}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">
                ลำดับ Step งาน (โหมด A)
              </span>
              <button
                onClick={addNewStep}
                className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> เพิ่ม Step
              </button>
            </div>

            {project.steps.length === 0 && (
              <div className="p-4 text-center text-slate-500 border border-dashed border-slate-800 rounded-lg">
                ยังไม่มี Step — กด “เพิ่ม Step” เพื่อออกแบบ System Flow
              </div>
            )}

            {project.steps.map((step, idx) => {
              const title = step.title.replace(/^\d+\.\s+/, '');
              const isCurrent = mode === 'modeA' && sim.activeStepIndex === idx;
              const isDragging = draggingStepId === step.id;
              const isJustAdded = justAddedStepId === step.id;
              const indicator = dropPosition?.id === step.id ? dropPosition : null;
              return (
                <article
                  key={step.id}
                  aria-label={`ขั้นตอน ${idx + 1}: ${title}`}
                  data-flow-step={step.id}
                  onPointerDown={(event) => {
                    const target = event.target as Element;
                    if (event.button !== 0 || target.closest('input, select, button, label')) return;
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    stepDrag.current = { id: step.id, pointer: event.pointerId, startY: event.clientY,
                      y: event.clientY, x: event.clientX, frame: null };
                    onHighlightStepAsset(step.id, null);
                  }}
                  onPointerMove={(event) => {
                    const drag = stepDrag.current;
                    if (!drag || drag.pointer !== event.pointerId) return;
                    drag.x = event.clientX;
                    drag.y = event.clientY;
                    if (drag.frame === null && Math.abs(drag.y - drag.startY) > 5) {
                      setDraggingStepId(drag.id);
                      trackStepDrag();
                    }
                  }}
                  onPointerUp={(event) => finishStepDrag(event, true)}
                  onPointerCancel={(event) => finishStepDrag(event, false)}
                  onLostPointerCapture={(event) => finishStepDrag(event, false)}
                  className={`relative space-y-2.5 rounded-lg border p-3 transition select-none ${
                    isJustAdded ? 'animate-step-pop-in ring-2 ring-sky-400/80 border-sky-400 bg-sky-950/50 ' : ''
                  }${
                    isDragging
                      ? 'cursor-grabbing opacity-50 ring-2 ring-sky-400 scale-[0.98] border-sky-400 bg-sky-950/60'
                      : isCurrent
                      ? 'cursor-grab border-sky-400 bg-sky-950/40'
                      : 'cursor-grab border-slate-700 bg-slate-900/70 hover:border-slate-600'
                  }`}
                >
                  {indicator && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 h-1 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.95)] ${
                        indicator.after ? '-bottom-1.5' : '-top-1.5'
                      }`}
                    />
                  )}
                  <div className="flex touch-none items-center gap-2">
                    <GripVertical className="h-4 w-4 shrink-0 text-slate-400" aria-label="กดค้างแล้วลากเพื่อสลับลำดับ" />
                    <span className="shrink-0 text-xs font-bold text-sky-300">{idx + 1}.</span>
                    <input
                      aria-label={`ชื่อขั้นตอน ${idx + 1}`}
                      value={title}
                      onFocus={() => onHighlightStepAsset(step.id, null)}
                      onChange={(event) => updateStep(step.id, { title: event.target.value })}
                      className="min-w-0 flex-1 rounded bg-transparent px-1 text-xs font-semibold text-slate-100 focus:bg-slate-800 cursor-text"
                    />
                    <button type="button" disabled={idx === 0}
                      onClick={() => reorderStep(step.id, project.steps[idx - 1].id, false)}
                      className="p-0.5 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer" title="เลื่อนขึ้น" aria-label={`เลื่อนขั้นตอน ${idx + 1} ขึ้น`}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={idx === project.steps.length - 1}
                      onClick={() => reorderStep(step.id, project.steps[idx + 1].id, true)}
                      className="p-0.5 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer" title="เลื่อนลง" aria-label={`เลื่อนขั้นตอน ${idx + 1} ลง`}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => deleteStep(step.id)}
                      className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer" title="ลบขั้นตอน" aria-label={`ลบขั้นตอน ${idx + 1}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-end gap-2">
                    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-slate-300">
                      คำสั่ง
                      <select value={step.action}
                        onFocus={() => onHighlightStepAsset(step.id, null)}
                        onChange={(event) => {
                          const action = event.target.value as FlowStepAction;
                          const patch: Partial<FlowStep> = { action };
                          if (action === 'convoy-move') {
                            patch.convoyRobotIds = step.convoyRobotIds?.length ? step.convoyRobotIds : project.robots.slice(0, 2).map((robot) => robot.id);
                            patch.convoySpacing = step.convoySpacing ?? 24;
                            patch.routeId = step.routeId || project.routes[0]?.id;
                          }
                          if ((action === 'pick-station' || action === 'transfer-amr') &&
                              !project.robots.some((robot) => robot.id === step.robotId && robot.kind === 'amr-ur')) {
                            patch.robotId = project.robots.find((robot) => robot.kind === 'amr-ur')?.id ?? '';
                          }
                          if (action === 'ur-load' || action === 'ur-unload') {
                            patch.urId = step.urId || project.stationURs[0]?.id;
                            patch.robotId = step.robotId || project.robots[0]?.id;
                            patch.stationId = step.stationId || project.stations[0]?.id;
                            patch.objectId = step.objectId || project.objects[0]?.id;
                          }
                          if (action === 'sensor-check') {
                            patch.sensorAssetId = step.sensorAssetId || project.assets.find((a) => a.kind === 'sensor' || a.kind === 'wise')?.id;
                            patch.sensorPass = step.sensorPass ?? true;
                          }
                          if (action === 'qc-inspect') {
                            patch.cameraAssetId = step.cameraAssetId || project.assets.find((a) => a.kind === 'camera')?.id;
                            patch.qcPass = step.qcPass ?? true;
                          }
                          updateStep(step.id, patch);
                          onHighlightStepAsset(step.id, null);
                        }}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                      >
                        {ACTION_GROUPS.map((group) => {
                          const visibleActions = group.actions.filter(
                            ([act]) => act !== 'ur-kit' || Boolean(project.kitting?.enabled) || step.action === 'ur-kit'
                          );
                          if (visibleActions.length === 0) return null;
                          return (
                            <optgroup key={group.title} label={group.title}>
                              {visibleActions.map(([action, label]) => (
                                <option key={action} value={action}>{label}</option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                    </label>
                    <label className="flex w-20 shrink-0 flex-col gap-1 text-[11px] text-slate-300">
                      เวลา (วิ)
                      <input type="number" min={0.5} step={0.5} value={step.duration}
                        onChange={(event) => updateStep(step.id, { duration: Math.max(0.5, Number(event.target.value)) })}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">{renderStepFields(step)}</div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
