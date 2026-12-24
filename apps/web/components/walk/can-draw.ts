interface Device extends Navigator {
  connection?: { effectiveType?: string };
  deviceMemory?: number;
}

/**
 * A phone with a very slow connection or little memory is better off with the pictures. Not so one
 * that is on "3g", which browsers say of good mobile connections too, or that saves data: the 3D is
 * about 2 MB, loads behind the pictures, and is kept for the next visit.
 */
function isWeak(): boolean {
  const { connection, deviceMemory = 8 } = navigator as Device;
  return /2g/.test(connection?.effectiveType ?? '') || deviceMemory < 4;
}

/** Whether this computer draws 3D itself. Without a graphics card the walk would crawl, and the page with it. */
export function canDraw(): boolean {
  if (isWeak()) return false;
  const gl = document
    .createElement('canvas')
    .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|basic render/i.test(name);
}
