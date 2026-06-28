uniform vec2 u_halfSize;

out vec2 vScreenCenterUv;
out vec2 vScreenHalfSize;

void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Screen-space bounding box of the plane (corners from u_halfSize)
    vec4 c1 = projectionMatrix * modelViewMatrix * vec4(-u_halfSize.x, -u_halfSize.y, 0.0, 1.0);
    vec4 c2 = projectionMatrix * modelViewMatrix * vec4( u_halfSize.x, -u_halfSize.y, 0.0, 1.0);
    vec4 c3 = projectionMatrix * modelViewMatrix * vec4(-u_halfSize.x,  u_halfSize.y, 0.0, 1.0);
    vec4 c4 = projectionMatrix * modelViewMatrix * vec4( u_halfSize.x,  u_halfSize.y, 0.0, 1.0);

    vec2 uv1 = c1.xy / c1.w * 0.5 + 0.5;
    vec2 uv2 = c2.xy / c2.w * 0.5 + 0.5;
    vec2 uv3 = c3.xy / c3.w * 0.5 + 0.5;
    vec2 uv4 = c4.xy / c4.w * 0.5 + 0.5;

    vec2 minUv = min(min(uv1, uv2), min(uv3, uv4));
    vec2 maxUv = max(max(uv1, uv2), max(uv3, uv4));

    vScreenCenterUv = (minUv + maxUv) * 0.5;
    vScreenHalfSize = (maxUv - minUv) * 0.5;
}
