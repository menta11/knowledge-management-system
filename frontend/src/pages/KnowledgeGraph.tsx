import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, App, Checkbox, Card, Dropdown, Empty, Spin } from 'antd';
import {
  ZoomInOutlined, ZoomOutOutlined, FullscreenOutlined,
  LockOutlined, UnlockOutlined, ExportOutlined,
  PlusOutlined, ThunderboltOutlined,
} from '@ant-design/icons';
import ForceGraph2D from 'react-force-graph-2d';
import { graphApi } from '../api/graph';
import type { GraphData, GraphStats, KnowledgeEdge } from '../types';
import CreateEdgeModal from '../components/graph/CreateEdgeModal';
import ManageEdgesModal from '../components/graph/ManageEdgesModal';

// 关系类型配置
const RELATION_CONFIG: Record<string, { label: string; color: string; dash?: number[] }> = {
  related_to: { label: '相关', color: '#94a3b8', dash: [4, 4] },
  depends_on: { label: '依赖', color: '#f59e0b' },
  derived_from: { label: '衍生自', color: '#8b5cf6', dash: [4, 4] },
  contradicts: { label: '矛盾', color: '#ef4444', dash: [2, 2] },
  supports: { label: '支持', color: '#22c55e' },
};

// 节点颜色
const NODE_COLORS = ['#3b82f6', '#8b5cf6', '#059669', '#ea580c', '#ef4444', '#0891b2'];

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  docId: string;
}

interface GraphLink {
  source: string;
  target: string;
  relationType: string;
  color: string;
  dash?: number[];
}

export default function KnowledgeGraph() {
  const navigate = useNavigate();
  const { message: messageApi } = App.useApp();

  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [relationFilters, setRelationFilters] = useState<Record<string, boolean>>(() => {
    const filters: Record<string, boolean> = {};
    Object.keys(RELATION_CONFIG).forEach((k) => { filters[k] = true; });
    return filters;
  });

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [manageModalOpen, setManageModalOpen] = useState(false);

  const refreshGraph = useCallback(() => {
    Promise.all([graphApi.getFullGraph(), graphApi.stats()])
      .then(([data, statsData]) => {
        setGraphData(data);
        setStats(statsData);
      })
      .catch(() => messageApi.error('刷新图谱数据失败'));
  }, [messageApi]);

  const fgRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 加载图数据
  useEffect(() => {
    Promise.all([graphApi.getFullGraph(), graphApi.stats()])
      .then(([data, statsData]) => {
        setGraphData(data);
        setStats(statsData);
      })
      .catch(() => messageApi.error('加载图谱数据失败'))
      .finally(() => setLoading(false));
  }, [messageApi]);

  // 构建 ForceGraph 数据
  const fgData = useMemo(() => {
    if (!graphData) return { nodes: [], links: [] };

    // 从后端返回的 nodes 开始（含所有文档，包括孤立文档）
    const nodeMap = new Map<string, GraphNode>();
    graphData.nodes.forEach((node, index) => {
      nodeMap.set(node.id, {
        id: node.id,
        name: node.title || node.id.slice(0, 8),
        val: 1,
        color: NODE_COLORS[index % NODE_COLORS.length],
        docId: node.id,
      });
    });

    // 叠加边的节点权重（边越多节点越大）
    graphData.edges.forEach((edge: KnowledgeEdge) => {
      const src = nodeMap.get(edge.source_id);
      const tgt = nodeMap.get(edge.target_id);
      if (src) src.val += 1;
      if (tgt) tgt.val += 1;
    });

    const nodes = Array.from(nodeMap.values());

    const links: GraphLink[] = graphData.edges
      .filter((e: KnowledgeEdge) => relationFilters[e.relation_type])
      .map((edge: KnowledgeEdge) => {
        const config = RELATION_CONFIG[edge.relation_type] || RELATION_CONFIG.related_to;
        return {
          source: edge.source_id,
          target: edge.target_id,
          relationType: edge.relation_type,
          color: config.color,
          dash: config.dash,
        };
      });

    return { nodes, links };
  }, [graphData, relationFilters]);

  // 选中节点的文档数据（用于详情卡片标题）
  const selectedNodeData = useMemo(() => {
    if (!selectedNodeId || !graphData) return null;
    return graphData.nodes.find((n) => n.id === selectedNodeId) || null;
  }, [selectedNodeId, graphData]);

  // 获取选中节点的边
  const selectedNodeEdges = useMemo(() => {
    if (!selectedNodeId || !graphData) return [];
    return graphData.edges.filter(
      (e: KnowledgeEdge) => e.source_id === selectedNodeId || e.target_id === selectedNodeId
    );
  }, [selectedNodeId, graphData]);

  const [autoRelateLoading, setAutoRelateLoading] = useState(false);

  const handleAutoRelate = useCallback(async () => {
    setAutoRelateLoading(true);
    try {
      const result = await graphApi.autoRelate();
      if (result.created > 0) {
        messageApi.success(`AI 发现 ${result.created} 条关联，跳过 ${result.skipped} 条已存在`);
        refreshGraph();
      } else {
        messageApi.info('未发现新的文档关联');
      }
    } catch {
      messageApi.error('AI 发现关联失败');
    } finally {
      setAutoRelateLoading(false);
    }
  }, [messageApi, refreshGraph]);

  const handleZoom = useCallback((factor: number) => {
    const fg = fgRef.current;
    if (!fg) return;
    const currentZoom = fg.zoom();
    fg.zoom(currentZoom * factor, 300);
  }, []);

  const handleReset = useCallback(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.zoomToFit(400, 40);
  }, []);

  const handleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      el.requestFullscreen();
    }
  }, []);

  const handleExportPNG = useCallback(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'knowledge-graph.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    messageApi.success('PNG 导出成功');
  }, [messageApi]);

  const handleExportJSON = useCallback(() => {
    if (!graphData) return;
    const blob = new Blob([JSON.stringify(graphData, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.download = 'knowledge-graph.json';
    link.href = URL.createObjectURL(blob);
    link.click();
    messageApi.success('JSON 导出成功');
  }, [graphData, messageApi]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip="加载图谱数据..." />
      </div>
    );
  }

  return (
    <>
      {/* 顶部栏 */}
      <div style={{
        height: 'var(--topbar-height)', borderBottom: '1px solid var(--color-border)',
        display: 'flex', alignItems: 'center', padding: '0 20px', gap: 12, flexShrink: 0,
      }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>知识图谱</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <Button size="small" icon={<FullscreenOutlined />} style={{ borderRadius: 8 }} onClick={handleFullscreen}>
            全屏
          </Button>
          <Dropdown menu={{
            items: [
              { key: 'png', label: '导出为 PNG', onClick: handleExportPNG },
              { key: 'json', label: '导出为 JSON', onClick: handleExportJSON },
            ],
          }} trigger={['click']}>
            <Button size="small" icon={<ExportOutlined />} style={{ borderRadius: 8 }}>导出</Button>
          </Dropdown>
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            style={{ borderRadius: 8 }}
            onClick={() => setCreateModalOpen(true)}
          >
            手动关联
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<ThunderboltOutlined />}
            style={{ borderRadius: 8, background: '#8b5cf6', borderColor: '#8b5cf6' }}
            onClick={handleAutoRelate}
            loading={autoRelateLoading}
          >
            AI 发现关联
          </Button>
        </div>
      </div>

      {/* 图谱区域 */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }} ref={containerRef}>
        {fgData.nodes.length === 0 ? (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <Empty description="暂无图谱数据，请先创建文档和关联" />
          </div>
        ) : (
          <ForceGraph2D
            ref={fgRef}
            graphData={fgData}
            nodeLabel="name"
            nodeVal="val"
            nodeColor={(node: any) => {
              if (node.id === selectedNodeId) return '#3b82f6';
              return node.color;
            }}
            nodeRelSize={6}
            nodeCanvasObject={(node: any, ctx: any, globalScale: number) => {
              const label = node.name;
              const fontSize = Math.max(12 / globalScale, 2);
              ctx.font = `${fontSize}px Sans-Serif`;
              const r = Math.max(Math.sqrt(node.val) * 3, 5);

              // 节点圆
              ctx.beginPath();
              ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
              ctx.fillStyle = node.id === selectedNodeId ? '#3b82f6' : node.color;
              ctx.fill();
              if (node.id === selectedNodeId) {
                ctx.strokeStyle = '#3b82f6';
                ctx.lineWidth = 2 / globalScale;
                ctx.stroke();
              }

              // 标签
              ctx.fillStyle = '#1f2937';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';
              ctx.fillText(label, node.x, node.y + r + 2 / globalScale);
            }}
            linkColor={(link: any) => link.color}
            linkLineDash={(link: any) => link.dash || null}
            linkWidth={1}
            linkDirectionalArrowLength={3}
            linkDirectionalArrowRelPos={1}
            linkCurvature={0.1}
            onNodeClick={(node: any) => {
              setSelectedNodeId(node.id === selectedNodeId ? null : node.id);
            }}
            onNodeDragEnd={(node: any) => {
              if (locked) {
                node.fx = node.x;
                node.fy = node.y;
              }
            }}
            cooldownTicks={100}
            enableNodeDrag={true}
            backgroundColor="#fafaff"
          />
        )}

        {/* 浮动工具栏 - 左上 */}
        <div style={{
          position: 'absolute', top: 12, left: 12,
          background: 'var(--color-bg)', borderRadius: 8,
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          display: 'flex', flexDirection: 'column', gap: 2, padding: 4,
        }}>
          <ToolIcon onClick={() => handleZoom(1.5)} title="放大"><ZoomInOutlined /></ToolIcon>
          <ToolIcon onClick={() => handleZoom(0.67)} title="缩小"><ZoomOutOutlined /></ToolIcon>
          <ToolIcon onClick={handleReset} title="重置视图">
            <span style={{ fontSize: 12 }}>⊙</span>
          </ToolIcon>
          <ToolIcon onClick={() => setLocked(!locked)} title={locked ? '解锁布局' : '锁定布局'}>
            {locked ? <LockOutlined /> : <UnlockOutlined />}
          </ToolIcon>
        </div>

        {/* 图例 - 左下 */}
        <div style={{
          position: 'absolute', bottom: 12, left: 12,
          background: 'var(--color-bg)', borderRadius: 8, padding: '8px 12px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          fontSize: 11,
        }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>关系类型</div>
          {Object.entries(RELATION_CONFIG).map(([key, config]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
              <svg width="24" height="8">
                <line
                  x1="0" y1="4" x2="24" y2="4"
                  stroke={config.color} strokeWidth="2"
                  strokeDasharray={config.dash?.join(',') || 'none'}
                />
              </svg>
              <span style={{ color: 'var(--color-text-secondary)' }}>{config.label}</span>
            </div>
          ))}
        </div>

        {/* 统计 - 右上 */}
        {stats && (
          <div style={{
            position: 'absolute', top: 12, right: 12,
            background: 'var(--color-bg)', borderRadius: 8, padding: '8px 14px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            display: 'flex', gap: 16, fontSize: 12,
          }}>
            <span><strong>{stats.node_count}</strong> <span style={{ color: 'var(--color-text-muted)' }}>节点</span></span>
            <span><strong>{stats.edge_count}</strong> <span style={{ color: 'var(--color-text-muted)' }}>关联</span></span>
            <span><strong>{stats.density.toFixed(2)}</strong> <span style={{ color: 'var(--color-text-muted)' }}>密度</span></span>
          </div>
        )}

        {/* 筛选 - 右上（统计下方） */}
        <div style={{
          position: 'absolute', top: 56, right: 12,
          background: 'var(--color-bg)', borderRadius: 8, padding: '8px 12px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)', fontSize: 12,
        }}>
          {Object.entries(RELATION_CONFIG).map(([key, config]) => (
            <div key={key} style={{ marginBottom: 2 }}>
              <Checkbox
                checked={relationFilters[key]}
                onChange={(e) => setRelationFilters((prev) => ({ ...prev, [key]: e.target.checked }))}
                style={{ fontSize: 12 }}
              >
                <span style={{ color: config.color }}>{config.label}</span>
              </Checkbox>
            </div>
          ))}
        </div>

        {/* 节点详情 - 右下 */}
        {selectedNodeId && (
          <Card
            style={{
              position: 'absolute', bottom: 12, right: 12, width: 280,
              boxShadow: '0 2px 8px rgba(0,0,0,0.1)', borderRadius: 10,
            }}
            styles={{ body: { padding: 14 } }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                📄 {selectedNodeData?.title || selectedNodeId.slice(0, 8)}
              </div>
              <Button size="small" type="link" onClick={() => setSelectedNodeId(null)}>关闭</Button>
            </div>

            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 8 }}>
              文档 ID: {selectedNodeId}
            </div>

            {/* 关联 */}
            <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 6 }}>
              关联 ({selectedNodeEdges.length})
            </div>
            {selectedNodeEdges.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 8 }}>无关联</div>
            ) : (
              <div style={{ marginBottom: 8 }}>
                {selectedNodeEdges.slice(0, 5).map((edge: KnowledgeEdge) => {
                  const isSource = edge.source_id === selectedNodeId;
                  const config = RELATION_CONFIG[edge.relation_type] || RELATION_CONFIG.related_to;
                  const otherId = isSource ? edge.target_id : edge.source_id;
                  const otherNode = graphData.nodes.find((n) => n.id === otherId);
                  const otherLabel = otherNode?.title || otherId.slice(0, 8);
                  return (
                    <div key={edge.id} style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      fontSize: 11, marginBottom: 3,
                    }}>
                      <span style={{
                        width: 6, height: 6, borderRadius: '50%',
                        background: config.color, flexShrink: 0,
                      }} />
                      <span style={{ color: 'var(--color-text-secondary)' }}>
                        {config.label} → {otherLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <Button
                size="small"
                type="primary"
                onClick={() => navigate(`/documents/${selectedNodeId}`)}
                style={{ borderRadius: 6, flex: 1 }}
              >
                打开文档
              </Button>
              <Button
                size="small"
                style={{ borderRadius: 6, flex: 1 }}
                onClick={() => setManageModalOpen(true)}
              >
                编辑关联
              </Button>
            </div>
          </Card>
        )}
      </div>

      <CreateEdgeModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={refreshGraph}
      />

      {selectedNodeId && (
        <ManageEdgesModal
          open={manageModalOpen}
          onClose={() => setManageModalOpen(false)}
          nodeId={selectedNodeId}
          edges={selectedNodeEdges}
          nodes={graphData?.nodes || []}
          onSuccess={refreshGraph}
        />
      )}
    </>
  );
}

// 工具栏图标按钮
function ToolIcon({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 32, height: 32, display: 'flex', alignItems: 'center',
        justifyContent: 'center', borderRadius: 6, cursor: 'pointer',
        border: 'none', background: 'none', color: 'var(--color-text-secondary)',
        fontSize: 14, transition: 'all 0.15s',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-bg-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
    >
      {children}
    </button>
  );
}
