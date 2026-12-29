import type { MockupViewState, StudioMockup, StudioVariation } from '../src/collab/types';
import { STUDIO_META, type StudioConfig } from '../src/studioMeta';
import type { Env } from './CollabRoom';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: 'studio_get_state',
    description:
      'Read the live Reel Studio session: current glide/snap physics, optical lens curve, edge prism strength, zoom, focused slide, user Pins (including exact mockup coordinates when pinned on an NB3 visual concept), active A/B variations, visual mockups with URLs, and latest motion capture links.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string', description: 'Live room ID (defaults to "default").' },
      },
    },
  },
  {
    name: 'studio_propose_variations',
    description:
      'Push 1 to 4 live A/B carousel feel/optics variations straight to the user’s open browser tab.',
    inputSchema: {
      type: 'object',
      required: ['variations'],
      properties: {
        roomId: { type: 'string' },
        variations: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          items: {
            type: 'object',
            required: ['id', 'label', 'note', 'configPatch'],
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              note: { type: 'string' },
              author: { type: 'string' },
              configPatch: { type: 'object' },
            },
          },
        },
      },
    },
  },
  {
    name: 'studio_clear_variations',
    description: 'Clear active A/B variations from the user’s live browser tab.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_push_mockup',
    description:
      'Push a visual UI concept mockup (e.g. from Nano Banana 3) straight onto the user’s live canvas in solo or ghost overlay mode so they can inspect and drop coordinate-tagged Pins on it.',
    inputSchema: {
      type: 'object',
      required: ['label'],
      properties: {
        roomId: { type: 'string' },
        id: { type: 'string' },
        label: { type: 'string' },
        note: { type: 'string' },
        author: { type: 'string' },
        imageBase64: { type: 'string' },
        mimeType: { type: 'string' },
        imageUrl: { type: 'string' },
        viewMode: { type: 'string', enum: ['solo', 'ghost', 'off'] },
        activate: { type: 'boolean' },
      },
    },
  },
  {
    name: 'studio_clear_mockups',
    description: 'Clear visual mockups from the room and return to the live component.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_highlight_part',
    description:
      'Highlight a specific UI part on the user’s screen (e.g. "category-strip", "top-ruler", "reel-track", "reel-card:spatial-audio", "bottom-ruler", "focus-caption").',
    inputSchema: {
      type: 'object',
      required: ['partId', 'label', 'note'],
      properties: {
        roomId: { type: 'string' },
        partId: { type: 'string' },
        label: { type: 'string' },
        note: { type: 'string' },
      },
    },
  },
  {
    name: 'studio_clear_highlight',
    description: 'Remove the active agent highlight from the user’s screen.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_request_capture',
    description:
      'Ask the user’s open browser tab to record a fresh 60fps WebM flick video AND 5-frame PNG Motion Filmstrip. Wait ~1.5s then call studio_get_capture.',
    inputSchema: {
      type: 'object',
      properties: { roomId: { type: 'string' } },
    },
  },
  {
    name: 'studio_get_capture',
    description:
      'Retrieve the latest captured motion artifacts: inline 5-frame PNG filmstrip + direct URLs to the 60fps WebM video and PNG filmstrip.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string' },
        includeFilmstripImage: { type: 'boolean' },
      },
    },
  },
  {
    name: 'studio_pull_recipe',
    description:
      'Pull the finalized Showcase Carousel recipe from the live session so any coding agent can implement the exact tuned infinite drag physics, snap spring, lens curve, edge prism, reactive ruler, reference mockups, and open pins in another project.',
    inputSchema: {
      type: 'object',
      properties: {
        roomId: { type: 'string' },
        targetFramework: {
          type: 'string',
          enum: ['all', 'react', 'css', 'motion', 'swiftui'],
        },
      },
    },
  },
];

function corsHeaders(): HeadersInit {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, accept, mcp-session-id',
  };
}

function rpcResult(id: string | number | null | undefined, result: unknown): Response {
  return Response.json({ jsonrpc: '2.0', id: id ?? null, result }, { headers: corsHeaders() });
}

function rpcError(id: string | number | null | undefined, code: number, message: string): Response {
  return Response.json(
    { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
    { status: 200, headers: corsHeaders() },
  );
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function decodeBase64ToBytes(raw: string, fallbackMime = 'image/png'): { mime: string; bytes: Uint8Array } {
  let mime = fallbackMime;
  let b64 = raw.trim();
  const dataUriMatch = /^data:([^;]+);base64,(.*)$/s.exec(b64);
  if (dataUriMatch) {
    mime = dataUriMatch[1];
    b64 = dataUriMatch[2];
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

function buildDesignRecipe(
  roomId: string,
  origin: string,
  config: StudioConfig,
  pins: Array<{
    id: string;
    partId: string;
    partLabel: string;
    sourceFile: string;
    mockupId?: string;
    mockupX?: number;
    mockupY?: number;
    note: string;
  }>,
  mockups: StudioMockup[],
  activeVariationLabel: string | null,
  targetFramework: string,
) {
  const response = clamp(config.response, 0.1, 1.2);
  const dampingRatio = clamp(config.dampingRatio, 0.25, 1.2);
  const omega0 = (2 * Math.PI) / response;
  const stiffness = roundTo(omega0 * omega0, 1);
  const damping = roundTo(2 * dampingRatio * omega0, 2);
  const appleBounce = roundTo(clamp(1 - dampingRatio, 0, 0.7), 2);
  const responseMs = Math.round(response * 1000);
  const lensPct = Math.round(clamp(config.lensCurve, 0, 1) * 100);
  const prismPct = Math.round(clamp(config.edgePrism, 0, 1) * 100);

  const cssTokens = [
    ':root {',
    `  --reel-coast-drag: ${roundTo(config.coastDrag, 2)};`,
    `  --reel-snap-response-ms: ${responseMs}ms;`,
    `  --reel-snap-damping-ratio: ${roundTo(dampingRatio, 3)};`,
    `  --reel-lens-curve: ${roundTo(config.lensCurve, 2)};`,
    `  --reel-edge-prism: ${roundTo(config.edgePrism, 2)};`,
    `  --reel-flick-tilt: ${roundTo(config.flickTilt, 2)};`,
    `  --reel-ruler-wave: ${roundTo(config.rulerWave, 2)};`,
    `  --reel-press-scale: ${roundTo(config.pressScale, 3)};`,
    '}',
  ].join('\n');

  const springOutputs: Record<string, unknown> = {
    trackPhysics: {
      mode: config.snapToCenter ? 'magnetic-snap' : 'free-coast',
      coastDragPerSec: roundTo(config.coastDrag, 2),
      snapDampingRatio: roundTo(dampingRatio, 3),
      snapResponseSeconds: roundTo(response, 3),
      snapResponseMs: responseMs,
      stiffness,
      damping,
      mass: 1,
    },
  };

  if (targetFramework === 'all' || targetFramework === 'motion' || targetFramework === 'react') {
    springOutputs.motionDev = {
      snap: { type: 'spring', visualDuration: roundTo(response, 3), bounce: appleBounce },
      snapPhysics: { type: 'spring', stiffness, damping, mass: 1 },
    };
  }
  if (targetFramework === 'all' || targetFramework === 'swiftui') {
    springOutputs.swiftUI = {
      snap: `.spring(duration: ${roundTo(response, 3)}, bounce: ${appleBounce})`,
    };
  }

  return {
    schemaVersion: '1.1',
    element: STUDIO_META.elementSlug,
    studio: STUDIO_META.id,
    roomId,
    targetFramework,
    activeVariation: activeVariationLabel,
    plainEnglishSummary: `${config.snapToCenter ? 'Magnetic snap' : 'Silky free-coast'} infinite carousel (drag ${roundTo(config.coastDrag, 1)}/s, ${responseMs}ms glide), ${lensPct}% concave lens curve, ${prismPct}% edge RGB prism smear, ${config.showRulers ? 'with reactive tick-mark rulers' : 'without rulers'}.`,
    spring: springOutputs,
    optics: {
      lensCurve: roundTo(config.lensCurve, 2),
      edgePrism: roundTo(config.edgePrism, 2),
      flickTilt: roundTo(config.flickTilt, 2),
      rulerWave: roundTo(config.rulerWave, 2),
      showRulers: config.showRulers,
      reducedTransparency: config.reducedTransparency,
      reducedMotion: config.reducedMotion,
    },
    cssTokens,
    implementationRules: [
      'Wrap card offsets symmetrically in [-totalWidth/2, +totalWidth/2) so infinite looping works seamlessly in both directions.',
      'Track pointer drag 1:1 with pointer capture and smoothed release velocity; zero out velocity if the pointer pauses >70ms before lift.',
      'Keep the center card 100% tack-sharp and only ramp lens curvature, subtle edge blur, and RGB chromatic dispersion near viewport edges and during high-velocity flicks.',
      'Use a 6px drag-vs-click threshold so clicking side cards or category labels glides smoothly without fighting drags.',
      'Support horizontal trackpad swipe, Shift+wheel, and ArrowLeft/ArrowRight keys alongside pointer dragging.',
      'Respect prefers-reduced-motion: disable tilt, RGB prism smear, and inertial coasting.',
    ],
    mockups: mockups.map((m) => ({
      id: m.id,
      label: m.label,
      note: m.note,
      author: m.author,
      url: `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(m.id)}`,
    })),
    pins: pins.map((p) => ({
      id: p.id,
      partId: p.partId,
      partLabel: p.partLabel,
      sourceFile: p.sourceFile,
      mockupId: p.mockupId,
      mockupX: p.mockupX,
      mockupY: p.mockupY,
      note: p.note,
    })),
  };
}

export async function handleMcpRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (request.method === 'GET') {
    return Response.json(
      {
        name: `${STUDIO_META.id}-mcp`,
        version: '0.2.0',
        transport: 'streamable-http',
        endpoint: '/mcp',
        tools: MCP_TOOLS.map((t) => t.name),
      },
      { headers: corsHeaders() },
    );
  }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders() });
  }

  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, 'Parse error: expected JSON-RPC 2.0 body');
  }

  const { id, method, params } = body;

  if (method === 'initialize') {
    return rpcResult(id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: `${STUDIO_META.id}-mcp`, version: '0.2.0' },
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return rpcResult(id, {});
  }

  if (method === 'tools/list') {
    return rpcResult(id, { tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = String(params?.name ?? '');
    const args = (params?.arguments ?? {}) as Record<string, unknown>;
    const roomId = typeof args.roomId === 'string' && args.roomId.trim() ? args.roomId.trim() : 'default';
    const origin = new URL(request.url).origin;
    const stub = env.COLLAB_ROOM.getByName(roomId);

    if (toolName === 'studio_get_state') {
      const state = await stub.getState(roomId);
      const captureUrls = state.lastCapture
        ? {
            filmstripUrl: `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/filmstrip.png`,
            videoUrl: state.lastCapture.hasVideo
              ? `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/motion.webm`
              : null,
          }
        : null;
      const mockupUrls = (state.mockups ?? []).map((m) => ({
        ...m,
        url: `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(m.id)}`,
      }));
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ...state, mockups: mockupUrls, captureUrls }, null, 2),
          },
        ],
      });
    }

    if (toolName === 'studio_propose_variations') {
      const rawVars = Array.isArray(args.variations) ? args.variations : [];
      const sanitized: StudioVariation[] = rawVars.slice(0, 4).map((v, i) => {
        const obj = v as Record<string, unknown>;
        return {
          id: String(obj.id || `var_${i + 1}`),
          label: String(obj.label || `Option ${String.fromCharCode(65 + i)}`),
          note: String(obj.note || ''),
          author: String(obj.author || 'AI Agent'),
          configPatch: (obj.configPatch ?? {}) as Partial<StudioConfig>,
          createdAt: Date.now(),
        };
      });
      const next = await stub.proposeVariations(roomId, sanitized);
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: `Pushed ${sanitized.length} live variation(s) to room "${roomId}": ${sanitized.map((v) => v.label).join(', ')}.`,
          },
        ],
        structuredContent: { roomId, variations: next.variations },
      });
    }

    if (toolName === 'studio_clear_variations') {
      await stub.clearVariations(roomId);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared variations in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_push_mockup') {
      const label = String(args.label || 'Visual Concept');
      const mockupId = String(args.id || label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || `mk_${Date.now().toString(36)}`);
      const note = String(args.note || '');
      const author = String(args.author || 'Nano Banana 3');
      const rawMode = String(args.viewMode || 'solo');
      const viewMode: MockupViewState['mode'] =
        rawMode === 'ghost' || rawMode === 'off' ? rawMode : 'solo';
      const activate = args.activate !== false;

      let bytes: Uint8Array;
      let mime = typeof args.mimeType === 'string' && args.mimeType ? args.mimeType : 'image/png';

      if (typeof args.imageBase64 === 'string' && args.imageBase64.trim()) {
        const decoded = decodeBase64ToBytes(args.imageBase64, mime);
        bytes = decoded.bytes;
        mime = decoded.mime;
      } else if (typeof args.imageUrl === 'string' && /^https?:\/\//.test(args.imageUrl)) {
        const res = await fetch(args.imageUrl);
        if (!res.ok) {
          return rpcError(id, -32000, `Failed to fetch imageUrl: HTTP ${res.status}`);
        }
        mime = res.headers.get('content-type') || mime;
        bytes = new Uint8Array(await res.arrayBuffer());
      } else {
        return rpcError(id, -32602, 'Provide either imageBase64 or a valid imageUrl');
      }

      if (bytes.byteLength > 8 * 1024 * 1024) {
        return rpcError(id, -32602, 'Mockup image exceeds 8 MB limit');
      }

      const meta: StudioMockup = {
        id: mockupId,
        label,
        note,
        author,
        mime,
        bytes: bytes.byteLength,
        createdAt: Date.now(),
      };
      const next = await stub.upsertMockup(roomId, meta, bytes, viewMode, activate);
      const url = `${origin}/api/collab/${encodeURIComponent(roomId)}/mockups/${encodeURIComponent(mockupId)}`;
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: `Pushed visual mockup "${label}" (${Math.round(bytes.byteLength / 1024)} KB) to room "${roomId}" in ${viewMode} mode: ${url}`,
          },
        ],
        structuredContent: { roomId, mockup: { ...meta, url }, mockupView: next.mockupView },
      });
    }

    if (toolName === 'studio_clear_mockups') {
      await stub.clearMockups(roomId);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared visual mockups in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_highlight_part') {
      const partId = String(args.partId || 'reel-track');
      const label = String(args.label || 'Agent note');
      const note = String(args.note || '');
      await stub.setCallout(roomId, { partId, label, note, createdAt: Date.now() });
      return rpcResult(id, {
        content: [{ type: 'text', text: `Highlighted "${partId}" on the user's live canvas.` }],
      });
    }

    if (toolName === 'studio_clear_highlight') {
      await stub.setCallout(roomId, null);
      return rpcResult(id, {
        content: [{ type: 'text', text: `Cleared callout in room "${roomId}".` }],
      });
    }

    if (toolName === 'studio_request_capture') {
      const { requestId } = await stub.requestCapture(roomId);
      return rpcResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                requestId,
                roomId,
                nextStep: 'Wait ~1.5s then call studio_get_capture.',
              },
              null,
              2,
            ),
          },
        ],
      });
    }

    if (toolName === 'studio_get_capture') {
      const includeImg = args.includeFilmstripImage !== false;
      const payload = await stub.getCapturePayload(roomId);
      if (!payload.meta) {
        return rpcResult(id, {
          content: [
            {
              type: 'text',
              text: `No motion capture in room "${roomId}" yet. Call studio_request_capture while the studio tab is open.`,
            },
          ],
        });
      }

      const content: Array<Record<string, unknown>> = [
        {
          type: 'text',
          text: JSON.stringify(
            {
              meta: payload.meta,
              filmstripUrl: `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/filmstrip.png`,
              videoUrl: payload.hasVideo
                ? `${origin}/api/collab/${encodeURIComponent(roomId)}/capture/motion.webm`
                : null,
            },
            null,
            2,
          ),
        },
      ];

      if (includeImg && payload.filmstripBase64) {
        content.push({
          type: 'image',
          data: payload.filmstripBase64,
          mimeType: 'image/png',
        });
      }

      return rpcResult(id, { content });
    }

    if (toolName === 'studio_pull_recipe') {
      const allowedFrameworks = ['all', 'react', 'css', 'motion', 'swiftui'];
      const rawFramework = typeof args.targetFramework === 'string' ? args.targetFramework : 'all';
      const targetFramework = allowedFrameworks.includes(rawFramework) ? rawFramework : 'all';
      const state = await stub.getState(roomId);
      const activeVar = state.activeVariationId
        ? state.variations.find((v) => v.id === state.activeVariationId) ?? null
        : null;
      const effectiveConfig: StudioConfig = activeVar
        ? { ...state.config, ...activeVar.configPatch }
        : state.config;
      const recipe = buildDesignRecipe(
        roomId,
        origin,
        effectiveConfig,
        state.pins,
        state.mockups ?? [],
        activeVar ? activeVar.label : null,
        targetFramework,
      );
      return rpcResult(id, {
        content: [{ type: 'text', text: JSON.stringify(recipe, null, 2) }],
        structuredContent: recipe,
      });
    }

    return rpcError(id, -32601, `Unknown MCP tool: ${toolName}`);
  }

  return rpcError(id, -32601, `Unsupported MCP method: ${method}`);
}
