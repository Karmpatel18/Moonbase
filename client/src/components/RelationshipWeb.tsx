import type { VillageState } from '@moonbase/shared';

interface Props {
  state: VillageState;
  selectedId: string | null;
  onSelectVillager: (id: string) => void;
}

export function RelationshipWeb({ state, selectedId, onSelectVillager }: Props) {
  const villagers = state.villagers;
  const cx = 170;
  const cy = 150;
  const r = 112;

  const nodes = villagers.map((v, i) => {
    const a = (i / villagers.length) * Math.PI * 2 - Math.PI / 2;
    return {
      v,
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
    };
  });

  const nodeById = new Map(nodes.map((n) => [n.v.id, n]));

  // Draw notable edges (or all edges from selected villager)
  const edges: Array<{
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    sentiment: number;
  }> = [];

  for (let i = 0; i < villagers.length; i++) {
    for (let j = i + 1; j < villagers.length; j++) {
      const a = villagers[i];
      const b = villagers[j];
      const sAB = a.opinions[b.id]?.sentiment ?? 0;
      const sBA = b.opinions[a.id]?.sentiment ?? 0;
      const avg = Math.round((sAB + sBA) / 2);
      const involvesSel = selectedId === a.id || selectedId === b.id;
      if (involvesSel || Math.abs(avg) >= 18) {
        const na = nodeById.get(a.id)!;
        const nb = nodeById.get(b.id)!;
        edges.push({
          key: `${a.id}_${b.id}`,
          x1: na.x,
          y1: na.y,
          x2: nb.x,
          y2: nb.y,
          sentiment: avg,
        });
      }
    }
  }

  return (
    <div className="panel-section">
      <div className="section-title">Crew Relationship Web</div>
      <p className="muted-sm">
        Click any crew node to inspect feelings. Green = friends, Red = rivals/wary.
      </p>
      <svg viewBox="0 0 340 300" className="rel-web-svg">
        {edges.map((e) => {
          const color =
            e.sentiment >= 30
              ? '#4ade80'
              : e.sentiment >= 12
                ? '#38bdf8'
                : e.sentiment <= -25
                  ? '#ef4444'
                  : e.sentiment <= -10
                    ? '#f59e0b'
                    : '#64748b';
          const opacity = Math.min(0.95, 0.28 + Math.abs(e.sentiment) / 80);
          return (
            <line
              key={e.key}
              x1={e.x1}
              y1={e.y1}
              x2={e.x2}
              y2={e.y2}
              stroke={color}
              strokeOpacity={opacity}
              strokeWidth={Math.abs(e.sentiment) >= 35 ? 2.4 : 1.4}
            />
          );
        })}

        {nodes.map(({ v, x, y }) => {
          const isSel = selectedId === v.id;
          return (
            <g
              key={v.id}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectVillager(v.id)}
            >
              <circle
                cx={x}
                cy={y}
                r={isSel ? 15 : 12}
                fill={v.suitColor}
                stroke={isSel ? '#f5f5f5' : '#171717'}
                strokeWidth={isSel ? 3 : 2}
              />
              <text
                x={x}
                y={y + 24}
                textAnchor="middle"
                fill="#e5e5e5"
                fontSize="9.5"
                fontWeight={isSel ? '700' : '500'}
              >
                {v.name.split(' ')[0]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
