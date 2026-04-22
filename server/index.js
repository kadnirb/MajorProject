import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import net from 'net';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const BLENDER_HOST = process.env.BLENDER_HOST || '127.0.0.1';
const BLENDER_PORT = parseInt(process.env.BLENDER_PORT || '9876');

function sendToBlender(code) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    let response = '';
    let resolved = false;
    function done(err, val) {
      if (resolved) return;
      resolved = true;
      client.destroy();
      if (err) reject(err);
      else resolve(val);
    }
    client.setTimeout(30000);
    client.connect(BLENDER_PORT, BLENDER_HOST, () => {
      client.write(JSON.stringify({ type: 'execute_code', params: { code } }));
    });
    client.on('data', (d) => {
      response += d.toString();
      try {
        const p = JSON.parse(response);
        p.status === 'error' ? done(new Error(p.message)) : done(null, p);
      } catch {}
    });
    client.on('end', () => { try { done(null, JSON.parse(response)); } catch { done(null, { status: 'ok' }); } });
    client.on('timeout', () => done(new Error('Blender timed out')));
    client.on('error', (e) => done(new Error('Cannot reach Blender: ' + e.message)));
  });
}

const SYSTEM = `You are a Blender 3D Python (bpy) code generator. You create 3D objects in Blender using Python.
Output ONLY raw Python code — no markdown, no backticks, no explanation, no comments.

Here is a PERFECT example of the code style you must always follow:

import bpy
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()

# Create body
bpy.ops.mesh.primitive_uv_sphere_add(radius=1.0, location=(0, 0, 0))
body = bpy.context.active_object
body.name = "Body"
bpy.ops.object.shade_smooth()

# Standard material
mat = bpy.data.materials.new(name="BodyMat")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.8, 0.2, 0.2, 1.0)
bsdf.inputs["Metallic"].default_value = 0.0
bsdf.inputs["Roughness"].default_value = 0.4
body.data.materials.append(mat)

# Emission/glow material (use this pattern for ANY glowing parts)
glow_mat = bpy.data.materials.new(name="GlowMat")
glow_mat.use_nodes = True
glow_mat.node_tree.nodes.clear()
emit_node = glow_mat.node_tree.nodes.new("ShaderNodeEmission")
emit_node.inputs["Color"].default_value = (0.0, 0.5, 1.0, 1.0)
emit_node.inputs["Strength"].default_value = 5.0
out_node = glow_mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
glow_mat.node_tree.links.new(emit_node.outputs["Emission"], out_node.inputs["Surface"])
some_part.data.materials.append(glow_mat)

# Light
bpy.ops.object.light_add(type='AREA', location=(3, -2, 4))
bpy.context.active_object.data.energy = 500

# Camera
bpy.ops.object.camera_add(location=(4, -4, 3))
bpy.context.active_object.rotation_euler = (1.1, 0, 0.785)
bpy.context.scene.camera = bpy.context.active_object

print("Done: example object")

IMPORTANT RULES:
- NEVER use bsdf.inputs["Emission"] — it does not exist, always use the ShaderNodeEmission node pattern above
- NEVER use bsdf.inputs["Emission Strength"] — it does not exist
- NEVER use obj.modifiers.append() — use obj.modifiers.new("name", 'TYPE') instead
- ALWAYS clear scene first with select_all + delete
- ALWAYS add a light and camera
- Build the object to look as accurate and detailed as possible
- Use multiple primitives to assemble complex shapes (e.g. a robot = cubes + cylinders + spheres)
- For organic shapes, use shade_smooth() and subdivision: obj.modifiers.new("Subd", 'SUBSURF').levels = 2
- Output ONLY Python code, nothing else`;

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body;
  const userPrompt = messages[messages.length - 1]?.content || '';

  if (!GROQ_API_KEY || GROQ_API_KEY === 'your_groq_api_key_here') {
    return res.status(500).json({ error: 'Please add your GROQ_API_KEY in server/.env' });
  }

  try {
    const response = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `Create in Blender 3D: ${userPrompt}\n\nRemember: output ONLY Python code, nothing else.` }
        ],
        temperature: 0.1,
        max_tokens: 2048,
      },
      {
        headers: {
          'Authorization': `Bearer ${GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    );

    let code = response.data.choices[0]?.message?.content?.trim() || '';
    // Strip any accidental markdown
    code = code.replace(/```python\n?/g, '').replace(/```\n?/g, '').trim();
    // Ensure starts with import bpy
    if (!code.startsWith('import bpy')) code = 'import bpy\n' + code;

    res.json({ text: `Building your ${userPrompt} in Blender!`, code });
  } catch (err) {
    console.error('Groq error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Groq error: ' + (err.response?.data?.error?.message || err.message) });
  }
});

app.post('/api/blender', async (req, res) => {
  const { code } = req.body;
  try {
    const result = await sendToBlender(code);
    res.json({ success: true, result });
  } catch (err) {
    console.error('Blender error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/health', async (_, res) => {
  let blenderOk = false;
  const groqOk = !!(GROQ_API_KEY && GROQ_API_KEY !== 'your_groq_api_key_here');
  try { await sendToBlender('print("ping")'); blenderOk = true; } catch {}
  res.json({ server: true, groq: groqOk, blender: blenderOk });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🧊 BlenderMind → http://localhost:${PORT}`);
  console.log(`🤖 Groq: llama-3.3-70b-versatile`);
  console.log(`🎨 Blender: ${BLENDER_HOST}:${BLENDER_PORT}\n`);
});
