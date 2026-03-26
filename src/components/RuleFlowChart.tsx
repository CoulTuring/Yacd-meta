import React, { useMemo } from 'react';
import { useQuery } from 'react-query';

import { fetchProxies } from '~/api/proxies';
import { fetchRules } from '~/api/rules';
import { ClashAPIConfig } from '~/types';

import s from './RuleFlowChart.module.scss';

type Props = {
  apiConfig: ClashAPIConfig;
};

type RuleItem = {
  type: string;
  payload: string;
  proxy: string;
};

type ProxyGroup = {
  name: string;
  type: string;
  now?: string;
};

// Layout constants
const COL_LEFT = 260; // center X of decision column
const COL_RIGHT = 580; // center X of target column
const ROW_START_Y = 60;
const ROW_HEIGHT = 90;
const DIAMOND_W = 200;
const DIAMOND_H = 44;
const BOX_W = 180;
const BOX_H = 40;
const PILL_W = 160;
const PILL_H = 38;
const ARROW_HEAD = 8;

function formatCondition(rule: RuleItem): string {
  switch (rule.type) {
    case 'GeoSite':
      return `GEOSITE: ${rule.payload}`;
    case 'GeoIP':
      return `GEOIP: ${rule.payload}`;
    case 'IPCIDR':
      return `IP-CIDR: ${rule.payload}`;
    case 'RuleSet':
      return `RULE-SET: ${rule.payload}`;
    case 'Match':
      return 'MATCH (all others)';
    case 'DomainSuffix':
      return `DOMAIN: ${rule.payload}`;
    default:
      return `${rule.type}: ${rule.payload || ''}`;
  }
}

// Merge consecutive IP-CIDR rules to the same target
function mergeRules(rules: RuleItem[]): RuleItem[] {
  const merged: RuleItem[] = [];
  for (const rule of rules) {
    const prev = merged[merged.length - 1];
    if (prev && prev.proxy === rule.proxy && prev.type === rule.type && rule.type === 'IPCIDR') {
      prev.payload = 'Private IPs';
    } else {
      merged.push({ ...rule });
    }
  }
  return merged;
}

// Colors for target types
function getTargetColor(proxy: string): { fill: string; stroke: string; text: string } {
  if (proxy === 'DIRECT') return { fill: 'rgba(59,130,246,0.15)', stroke: '#3b82f6', text: '#60a5fa' };
  if (proxy === 'REJECT') return { fill: 'rgba(239,68,68,0.15)', stroke: '#ef4444', text: '#f87171' };
  return { fill: 'rgba(16,185,129,0.15)', stroke: '#10b981', text: '#34d399' };
}

// SVG arrow marker
function ArrowMarker({ id, color }: { id: string; color: string }) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth={ARROW_HEAD} markerHeight={ARROW_HEAD} orient="auto-start-fix">
      <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
    </marker>
  );
}

// Diamond shape for decision nodes
function Diamond({ cx, cy, w, h, label, isMatch }: { cx: number; cy: number; w: number; h: number; label: string; isMatch?: boolean }) {
  const hw = w / 2;
  const hh = h / 2;
  const points = `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;

  return (
    <g>
      <polygon
        points={points}
        fill={isMatch ? 'rgba(168,85,247,0.15)' : 'var(--bg-log-info-card)'}
        stroke={isMatch ? '#a855f7' : 'var(--color-separator)'}
        strokeWidth="1.5"
      />
      <text
        x={cx}
        y={cy + 1}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--color-text)"
        fontSize="10"
        fontFamily="var(--font-mono)"
      >
        {label.length > 28 ? label.slice(0, 26) + '…' : label}
      </text>
    </g>
  );
}

// Rounded rectangle for target nodes
function TargetBox({ cx, cy, proxy, now }: { cx: number; cy: number; proxy: string; now: string }) {
  const colors = getTargetColor(proxy);
  const hw = BOX_W / 2;
  const hh = BOX_H / 2;
  const displayNow = now && now !== proxy ? ` → ${now}` : '';
  const fullLabel = proxy + displayNow;

  return (
    <g>
      <rect
        x={cx - hw}
        y={cy - hh}
        width={BOX_W}
        height={BOX_H}
        rx={8}
        fill={colors.fill}
        stroke={colors.stroke}
        strokeWidth="1.5"
      />
      <text
        x={cx}
        y={now && now !== proxy ? cy - 5 : cy + 1}
        textAnchor="middle"
        dominantBaseline="central"
        fill={colors.text}
        fontSize="12"
        fontWeight="600"
      >
        {proxy}
      </text>
      {now && now !== proxy && (
        <text
          x={cx}
          y={cy + 11}
          textAnchor="middle"
          dominantBaseline="central"
          fill={colors.text}
          fontSize="9"
          opacity="0.7"
        >
          now: {now.length > 20 ? now.slice(0, 18) + '…' : now}
        </text>
      )}
    </g>
  );
}

// Arrow line with head
function Arrow({ x1, y1, x2, y2, markerId, dashed }: { x1: number; y1: number; x2: number; y2: number; markerId: string; dashed?: boolean }) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2 - ARROW_HEAD + 2}
      stroke="var(--color-text-secondary)"
      strokeWidth="1.5"
      strokeDasharray={dashed ? '4 3' : undefined}
      markerEnd={`url(#${markerId})`}
      opacity="0.6"
    />
  );
}

// Arrow with right-angle turn (down then right)
function ArrowRight({ x1, y1, x2, y2, markerId }: { x1: number; y1: number; x2: number; y2: number; markerId: string }) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2 - ARROW_HEAD + 2}
      y2={y2}
      stroke="var(--color-text-secondary)"
      strokeWidth="1.5"
      markerEnd={`url(#${markerId})`}
      opacity="0.6"
    />
  );
}

// Small label on arrows
function ArrowLabel({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fill="var(--color-text-secondary)"
      fontSize="9"
      fontWeight="500"
    >
      {text}
    </text>
  );
}

export default function RuleFlowChart({ apiConfig }: Props) {
  const { data: rules, isLoading: rulesLoading } = useQuery(
    ['/rules', apiConfig],
    () => fetchRules('/rules', apiConfig),
    { refetchInterval: 15000 }
  );

  const { data: proxiesData, isLoading: proxiesLoading } = useQuery(
    ['/proxies', apiConfig],
    () => fetchProxies(apiConfig),
    { refetchInterval: 15000 }
  );

  const { mergedRules, proxyGroups } = useMemo(() => {
    const proxyGroups: Record<string, ProxyGroup> = {};
    if (proxiesData?.proxies) {
      for (const [name, p] of Object.entries(proxiesData.proxies) as [string, any][]) {
        if (p.type === 'Selector' || p.type === 'Smart') {
          proxyGroups[name] = { name, type: p.type, now: p.now };
        }
      }
    }
    return { mergedRules: mergeRules(rules || []), proxyGroups };
  }, [rules, proxiesData]);

  if (rulesLoading || proxiesLoading) {
    return <div className={s.loading}>Loading rules...</div>;
  }

  const rowCount = mergedRules.length;
  const svgHeight = ROW_START_Y + rowCount * ROW_HEIGHT + 40;
  const svgWidth = 760;

  // Deduplicate targets for right column positioning
  const targetMap = new Map<string, number[]>();
  mergedRules.forEach((rule, i) => {
    const existing = targetMap.get(rule.proxy);
    if (existing) existing.push(i);
    else targetMap.set(rule.proxy, [i]);
  });

  return (
    <div className={s.container}>
      <div className={s.title}>Rule Flow</div>
      <div className={s.chartWrap}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={s.svg}
        >
          <defs>
            <ArrowMarker id="arrowDown" color="var(--color-text-secondary)" />
            <ArrowMarker id="arrowRight" color="var(--color-text-secondary)" />
          </defs>

          {/* Start pill */}
          <rect
            x={COL_LEFT - PILL_W / 2}
            y={10}
            width={PILL_W}
            height={PILL_H}
            rx={PILL_H / 2}
            fill="var(--color-focus-blue)"
          />
          <text
            x={COL_LEFT}
            y={29}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fff"
            fontSize="13"
            fontWeight="600"
          >
            Incoming Traffic
          </text>

          {/* Arrow from start to first decision */}
          <Arrow
            x1={COL_LEFT}
            y1={10 + PILL_H}
            x2={COL_LEFT}
            y2={ROW_START_Y + DIAMOND_H / 2 - DIAMOND_H / 2}
            markerId="arrowDown"
          />

          {mergedRules.map((rule, i) => {
            const cy = ROW_START_Y + i * ROW_HEIGHT + DIAMOND_H;
            const isMatch = rule.type === 'Match';
            const isLast = i === rowCount - 1;
            const label = formatCondition(rule);
            const now = proxyGroups[rule.proxy]?.now || '';

            return (
              <g key={i}>
                {/* Decision diamond */}
                <Diamond
                  cx={COL_LEFT}
                  cy={cy}
                  w={DIAMOND_W}
                  h={DIAMOND_H}
                  label={label}
                  isMatch={isMatch}
                />

                {/* Arrow right: decision -> target */}
                <ArrowRight
                  x1={COL_LEFT + DIAMOND_W / 2}
                  y1={cy}
                  x2={COL_RIGHT - BOX_W / 2}
                  y2={cy}
                  markerId="arrowRight"
                />

                {/* "yes" label on right arrow */}
                <ArrowLabel
                  x={(COL_LEFT + DIAMOND_W / 2 + COL_RIGHT - BOX_W / 2) / 2}
                  y={cy - 8}
                  text={isMatch ? '' : 'yes'}
                />

                {/* Target box */}
                <TargetBox cx={COL_RIGHT} cy={cy} proxy={rule.proxy} now={now} />

                {/* Arrow down to next decision (if not last) */}
                {!isLast && (
                  <>
                    <Arrow
                      x1={COL_LEFT}
                      y1={cy + DIAMOND_H / 2}
                      x2={COL_LEFT}
                      y2={cy + ROW_HEIGHT - DIAMOND_H / 2}
                      markerId="arrowDown"
                    />
                    <ArrowLabel
                      x={COL_LEFT - 14}
                      y={cy + ROW_HEIGHT / 2}
                      text="no"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
