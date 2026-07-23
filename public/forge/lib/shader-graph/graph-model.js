// graph-model.js — pure data-shape helpers for the Forge shader-node graph.
// No DOM, no THREE. Imported by the inline editor and by unit tests.

export const NODE_COL = {
  TEX_IMAGE: '#3fb950', TEX_NOISE: '#a371f7', TEX_VORONOI: '#a371f7', TEX_WAVE: '#a371f7', TEX_MUSGRAVE: '#a371f7',
  BSDF_PRINCIPLED: '#1f6feb', MIX_SHADER: '#f0883e', MIX: '#f0883e', MIX_RGB: '#f0883e', OUTPUT_MATERIAL: '#f778ba',
  VALTORGB: '#d29922', MATH: '#8b949e', VERTEX_COLOR: '#3fd68f', ATTRIBUTE: '#3fd68f', MAPPING: '#6e7681', TEX_COORD: '#6e7681', NORMAL_MAP: '#79c0ff', BUMP: '#79c0ff'
};

export const SN_INPUTS = {
  RGB: [], VALUE: [], MATH: ['Value', 'Value_001'], MIX_RGB: ['Color1', 'Color2', 'Fac'], MIX: ['Color1', 'Color2', 'Fac'],
  TEX_NOISE: ['Vector', 'Scale'], TEX_MUSGRAVE: ['Vector', 'Scale'], TEX_VORONOI: ['Vector', 'Scale'], TEX_WAVE: ['Vector', 'Scale'], TEX_GRADIENT: ['Vector'],
  BSDF_PRINCIPLED: ['Base Color', 'Roughness', 'Metallic', 'Normal'], OUTPUT_MATERIAL: ['Surface'],
  VALTORGB: ['Fac'], MAPPING: ['Vector'], MIX_SHADER: ['Shader', 'Shader_001', 'Fac']
};

export const SN_OUTPUTS = {
  RGB: ['Color'], VALUE: ['Value'], MATH: ['Value'], MIX_RGB: ['Color'], MIX: ['Color'],
  TEX_NOISE: ['Fac'], TEX_MUSGRAVE: ['Fac'], TEX_VORONOI: ['Distance'], TEX_WAVE: ['Color'], TEX_GRADIENT: ['Color'],
  BSDF_PRINCIPLED: ['BSDF'], OUTPUT_MATERIAL: [], VALTORGB: ['Color'], MAPPING: ['Vector'], MIX_SHADER: ['Shader']
};

export function socketNames(type) {
  return {
    inputs: SN_INPUTS[type] || ['Color'],
    outputs: SN_OUTPUTS[type] || ['Color']
  };
}

export function uniqueNodeName(nodes, type) {
  const base = String(type).replace(/[^a-zA-Z0-9_]/g, '') || 'Node';
  let i = 1;
  while (nodes.find(n => n.name === base + '.' + i)) i++;
  return base + '.' + i;
}

export function defaultLocation(nodes) {
  let cx = 0, cy = 0, n = 0;
  for (const node of (nodes || [])) {
    const l = node.location || [0, 0];
    cx += l[0];
    cy += l[1];
    n++;
  }
  return n ? [cx / n + 40, cy / n] : [0, 0];
}

export function createNode(type, name, location) {
  const node = { name, type, location: [location[0], location[1]], inputs: {} };
  switch (type) {
    case 'RGB': node.color = [0.8, 0.8, 0.8]; break;
    case 'VALUE': node.value = 0.5; break;
    case 'MATH': node.operation = 'ADD'; node.inputs = { Value: 0, Value_001: 1 }; break;
    case 'MIX_RGB': node.blend_type = 'MIX'; node.inputs = { Fac: 0.5, Color1: [0, 0, 0], Color2: [1, 1, 1] }; break;
    case 'TEX_NOISE': node.inputs = { Scale: 5 }; break;
    case 'TEX_IMAGE': node.image = ''; break;
    case 'BSDF_PRINCIPLED': node.inputs = { 'Base Color': [0.8, 0.8, 0.8], Roughness: 0.5, Metallic: 0 }; break;
  }
  return node;
}

export function addNode(material, type) {
  const m = material || { nodes: [], connections: [] };
  m.nodes = m.nodes || [];
  m.connections = m.connections || [];
  const loc = defaultLocation(m.nodes);
  const name = uniqueNodeName(m.nodes, type);
  const node = createNode(type, name, [loc[0] + (Math.random() * 60 - 30), loc[1] + (Math.random() * 60 - 30)]);
  m.nodes.push(node);
  return { material: m, node };
}

export function deleteNode(material, name) {
  const m = material || { nodes: [], connections: [] };
  m.nodes = (m.nodes || []).filter(n => n.name !== name);
  m.connections = (m.connections || []).filter(c =>
    (c.from_node || c.from) !== name && (c.to_node || c.to) !== name
  );
  return m;
}

export function addConnection(material, fromNode, fromSocket, toNode, toSocket) {
  const m = material || { nodes: [], connections: [] };
  m.connections = m.connections || [];
  // replace any existing connection to the same target socket
  m.connections = m.connections.filter(c => !((c.to_node || c.to) === toNode && (c.to_socket || c.to_socket) === toSocket));
  m.connections.push({ from_node: fromNode, from_socket: fromSocket, to_node: toNode, to_socket: toSocket });
  return m;
}

export function connectionsTo(conns, toNode, toSocket) {
  return (conns || []).filter(c =>
    (c.to_node || c.to) === toNode && (c.to_socket || c.to_socket) === toSocket
  );
}

export function byName(nodes) {
  const map = new Map();
  for (const n of nodes || []) map.set(n.name, n);
  return map;
}
