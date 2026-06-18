// ═══ EEVEE → THREE.JS BRIDGE v2 — Blender visual quality mirror ═══
// Queries Blender 5.1.2 Docker container for EEVEE Next settings
// Translates to Three.js equivalents

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BLENDER_CONTAINER = 'blender';

// ═══════════════════════════════════════════
//  QUERY EEVEE SETTINGS FROM BLENDER 5.1
// ═══════════════════════════════════════════
function queryEeveeSettings(callback) {
  var script = [
    'import bpy, json',
    'scene = bpy.context.scene',
    'eevee = scene.eevee',
    'render = scene.render',
    'world = scene.world',
    'camera = scene.camera',
    '',
    'data = {}',
    'data["shadows_enabled"] = getattr(eevee, "use_shadows", True)',
    'data["taa_samples"] = getattr(eevee, "taa_render_samples", 64)',
    'data["use_raytracing"] = getattr(eevee, "use_raytracing", False)',
    '',
    'if camera and camera.data:',
    '  data["camera_fov"] = round(camera.data.angle * 57.2958, 1)',
    '  data["camera_near"] = round(camera.data.clip_start, 3)',
    '  data["camera_far"] = round(camera.data.clip_end, 1)',
    'else:',
    '  data["camera_fov"] = 60',
    '  data["camera_near"] = 0.1',
    '  data["camera_far"] = 1000',
    '',
    'if world:',
    '  try:',
    '    wc = world.color',
    '    data["world_color_rgb"] = [round(wc[0],3), round(wc[1],3), round(wc[2],3)]',
    '    data["world_intensity"] = round(wc[3], 3) if len(wc) > 3 else 0.4',
    '  except:',
    '    data["world_color_rgb"] = [0.25, 0.25, 0.4]',
    '    data["world_intensity"] = 0.4',
    'else:',
    '  data["world_color_rgb"] = [0.25, 0.25, 0.4]',
    '  data["world_intensity"] = 0.4',
    '',
    'try:',
    '  data["exposure"] = round(render.film.exposure, 2)',
    'except:',
    '  data["exposure"] = 1.0',
    '',
    'try:',
    '  data["look"] = render.view_settings.look',
    'except:',
    '  data["look"] = "None"',
    '',
    'data["object_count"] = len(bpy.data.objects)',
    'data["mesh_count"] = sum(1 for o in bpy.data.objects if o.type == "MESH")',
    'data["light_count"] = sum(1 for o in bpy.data.objects if o.type == "LIGHT")',
    'data["material_count"] = len(bpy.data.materials)',
    '',
    'print("EEVEE_DATA:" + json.dumps(data))',
  ].join('\n');

  var scriptPath = '/tmp/eevee_query_' + Date.now() + '.py';
  fs.writeFileSync(scriptPath, script);

  try {
    execSync('docker cp "' + scriptPath + '" ' + BLENDER_CONTAINER + ':"' + scriptPath + '"', { timeout: 5000 });
    var stdout = execSync('docker exec ' + BLENDER_CONTAINER + ' blender -b --python "' + scriptPath + '" 2>/dev/null', { timeout: 30000, maxBuffer: 5 * 1024 * 1024 }).toString();
    var match = stdout.match(/EEVEE_DATA:(\{[\s\S]*\})/);
    if (match) {
      var eeveeData = JSON.parse(match[1]);
      var threeJS = translateEeveeToThreeJS(eeveeData);
      callback(null, { eevee: eeveeData, threejs: threeJS });
    } else {
      callback(new Error('Could not parse EEVEE settings. Blender output: ' + stdout.slice(0, 200)));
    }
  } catch(e) {
    callback(new Error('Blender query failed: ' + e.message.slice(0, 200)));
  } finally {
    try { fs.unlinkSync(scriptPath); } catch(e) {}
    try { execSync('docker exec ' + BLENDER_CONTAINER + ' rm -f "' + scriptPath + '" 2>/dev/null', { timeout: 3000 }); } catch(e) {}
  }
}

// ═══════════════════════════════════════════
//  EEVEE → THREE.JS TRANSLATION
// ═══════════════════════════════════════════
function translateEeveeToThreeJS(eeveeData) {
  return {
    shadows: { enabled: eeveeData.shadows_enabled !== false },
    bloom: { enabled: false, strength: 0.5, threshold: 0.6, radius: 0.5 },
    ambient: {
      color: eeveeData.world_color_rgb ?
        '#' + eeveeData.world_color_rgb.map(function(v){ return Math.round(v*255).toString(16).padStart(2,'0'); }).join('') : '#404060',
      intensity: eeveeData.world_intensity || 0.4,
    },
    camera: {
      fov: eeveeData.camera_fov || 60,
      near: eeveeData.camera_near || 0.1,
      far: eeveeData.camera_far || 1000,
    },
    colorManagement: {
      exposure: eeveeData.exposure || 1.0,
      look: eeveeData.look || 'None',
    },
    stats: {
      objects: eeveeData.object_count || 0,
      meshes: eeveeData.mesh_count || 0,
      lights: eeveeData.light_count || 0,
      materials: eeveeData.material_count || 0,
    },
  };
}

// ═══════════════════════════════════════════
//  GENERATE APPLY SCRIPT
// ═══════════════════════════════════════════
function generateApplyScript(threeJS) {
  var lines = [];
  lines.push('// EEVEE to Three.js settings');
  lines.push('(function(){');
  if (threeJS.shadows && threeJS.shadows.enabled) {
    lines.push('if(typeof builderRenderer!=="undefined"){builderRenderer.shadowMap.enabled=true;}');
  }
  if (threeJS.ambient) {
    lines.push('if(typeof builderScene!=="undefined"){builderScene.traverse(function(o){if(o.isAmbientLight){o.intensity=' + threeJS.ambient.intensity + ';}});}');
  }
  if (threeJS.camera) {
    lines.push('if(typeof builderCamera!=="undefined"){builderCamera.fov=' + threeJS.camera.fov + ';builderCamera.updateProjectionMatrix();}');
  }
  var logParts = ['[EEVEE/Three]'];
  if (threeJS.shadows) logParts.push('shadows=' + threeJS.shadows.enabled);
  if (threeJS.ambient) logParts.push('ambient=' + threeJS.ambient.intensity);
  if (threeJS.camera) logParts.push('fov=' + threeJS.camera.fov);
  lines.push("console.log('" + logParts.join(' ') + "');");
  lines.push('})();');
  return lines.join('\n');
}

// ═══════════════════════════════════════════
//  EXPRESS ROUTES
// ═══════════════════════════════════════════
module.exports = function(app) {
  app.get('/api/eevee/settings', function(req, res) {
    queryEeveeSettings(function(err, result) {
      if (err) return res.status(500).json({ error: err.message });
      res.json(result);
    });
  });

  app.get('/api/eevee/apply', function(req, res) {
    queryEeveeSettings(function(err, result) {
      if (err) return res.status(500).json({ error: err.message });
      var script = generateApplyScript(result.threejs);
      res.json({ success: true, script: script, settings: result });
    });
  });

  console.log('[EEVEE/Three] Bridge routes active');
};
