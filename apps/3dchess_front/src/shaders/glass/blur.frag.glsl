uniform sampler2D tDiffuse;
uniform vec2 u_resolution;
uniform vec2 u_direction;
uniform float u_frost;
uniform vec2 u_glassCenterUv;
uniform vec2 u_glassHalfSizeUv;
uniform float u_glassRadius;

out vec4 fragColor;

const int blurRad = 32;
const float weight[32] = float[] (0.049870, 0.049482, 0.048336, 0.046484, 0.044010, 0.041022, 0.037644, 0.034009, 0.030248, 0.026486, 0.022832, 0.019377, 0.016190, 0.013318, 0.010785, 0.008599, 0.006749, 0.005215, 0.003968, 0.002972, 0.002191, 0.001591, 0.001137, 0.000800, 0.000554, 0.000378, 0.000254, 0.000168, 0.000109, 0.000070, 0.000044, 0.000027);

float box(in vec2 p, in vec2 b, in vec4 r) {
    r.xy = (p.x > 0.0) ? r.xy : r.zw;
    r.x  = (p.y > 0.0) ? r.x  : r.y;
    vec2 q = abs(p) - b + r.x;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
}

// 1 inside the rounded glass, 0 outside, with a 2px soft edge
float glassMask(vec2 uv) {
    // Aspect ratio correction: scale X so Euclidean distances are uniform
    float aspect = u_resolution.x / u_resolution.y;
    vec2 m2 = (uv - u_glassCenterUv) * vec2(aspect, 1.0);
    vec2 wh = u_glassHalfSizeUv * vec2(aspect, 1.0);
    float r = min(wh.x, wh.y) * u_glassRadius;
    vec4 vr = vec4(r);
    float dist = box(m2, wh, vr);
    float softness = 2.0 / u_resolution.y;
    return 1.0 - smoothstep(0.0, softness, dist);
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 fragSize = vec2(1.0) / u_resolution;
    float radius = max(0.5, u_frost * 50.0);

    float baseMask = glassMask(uv);
    vec3 sharp = texture(tDiffuse, uv).rgb;

    // Outside the glass region: output sharp background directly,
    // skipping 64 texture samples for the majority of screen pixels.
    if (baseMask == 0.0) {
        fragColor = vec4(sharp, 1.0);
        return;
    }

    // Masked Gaussian blur: only sample from inside the rounded glass region
    vec3 col = sharp * weight[0] * baseMask;
    float total = weight[0] * baseMask;

    for(int i = 1; i < blurRad; ++i) {
        vec2 offset = u_direction * fragSize * float(i) * radius;

        float maskP = glassMask(uv + offset);
        col += texture(tDiffuse, uv + offset).rgb * weight[i] * maskP;
        total += weight[i] * maskP;

        float maskM = glassMask(uv - offset);
        col += texture(tDiffuse, uv - offset).rgb * weight[i] * maskM;
        total += weight[i] * maskM;
    }

    col /= total;

    // Inside glass: blurred. Outside glass: sharp.
    fragColor = vec4(mix(sharp, col, baseMask), 1.0);
}
