//https://www.shadertoy.com/view/wcKSRD

// Sampled blurred background texture (output of the two-pass Gaussian blur)
uniform sampler2D tDiffuse;
// Viewport pixel dimensions
uniform vec2 u_resolution;
// Lens refraction strength — larger values produce weaker distortion
uniform float u_refraction;
// Corner radius of the glass pane (0 = sharp rectangle, 1 = max rounded)
uniform float u_radius;
// Mix factor toward u_opacityColor (0 = fully transparent tint, 1 = solid color)
uniform float u_opacity;
// Tint color applied over the refracted background
uniform vec3 u_opacityColor;

// Screen-space UV of the glass pane center (computed in vertex shader)
in vec2 vScreenCenterUv;
// Screen-space half-extents (width/2, height/2) of the glass pane in UV units
in vec2 vScreenHalfSize;
out vec4 fragColor;

// Sharpness of the edge transition — lower values = harder edges
#define sharp 0.1

// Clamps a value to [0, 1]
float _clamp(float a) {
    return clamp(a, 0.0, 1.0);
}

// Signed distance function for a rounded rectangle.
// p  : point relative to rect center
// b  : half-size of the rect
// r  : vec4 of corner radii (all four corners equal in practice)
// Returns negative values inside the shape, positive outside.
float box(in vec2 p, in vec2 b, in vec4 r) {
    r.xy = (p.x > 0.0) ? r.xy : r.zw;
    r.x  = (p.y > 0.0) ? r.x  : r.y;
    vec2 q = abs(p) - b + r.x;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
}

void main() {
    // Aspect ratio correction: scale X so the SDF operates in square-pixel space.
    // Without this, the rounded rectangle stretches with the viewport.
    float aspect = u_resolution.x / u_resolution.y;

    vec2 screenUv = gl_FragCoord.xy / u_resolution;

    // Transform to square-pixel space for uniform Euclidean distances
    vec2 m2 = (screenUv - vScreenCenterUv) * vec2(aspect, 1.0);
    vec2 wh = vScreenHalfSize * vec2(aspect, 1.0);
    vec2 px1 = vec2(1.0) / u_resolution * vec2(aspect, 1.0);
    vec2 px4 = vec2(4.0) / u_resolution * vec2(aspect, 1.0);

    // Corner radius in square-pixel space, clamped to the smaller half-edge
    float rScreen = min(wh.x, wh.y) * u_radius;
    vec4 vr = vec4(rScreen);

    // --- SDF bands for layered visual effects ---

    // Base shape: 1 inside the glass, 0 outside, with a sharp transition
    float dist = box(m2, wh, vr);
    float rb1 = _clamp(-dist / sharp * 32.0);

    // Outer rim (1px expansion): used for the bright edge highlight
    float distOuter = box(m2, wh + px1, vr);
    float rb2 = _clamp(-distOuter / sharp * 16.0) - _clamp(-dist / sharp * 16.0);

    // Gradient band (±4px): used for corner darkening / thickness illusion
    float distOuterGrad = box(m2, wh + px4, vr);
    float distInnerGrad = box(m2, wh - px4, vr);
    float rb3 = _clamp(-distOuterGrad / sharp * 4.0) - _clamp(-distInnerGrad / sharp * 4.0);

    // Antialiased mask: smoothly transitions from 0 (outside) to 1 (inside)
    float transition = smoothstep(0.0, 1.0, rb1);

    if (transition > 0.0) {
        // --- Lens refraction ---
        // _clamp(-dist / u_refraction) -> dist resultante de SDF, negativo represanta las distancias internas. (mas inteso centro que bordes)
        // Divido por valor de la refracción para aumentar el valor.
        // _clamp para limitar los valores entre 0.0 y 1.0
        // pow de 0.25, para definir una reducción, resulta en una caida más suave
        // sin(x * PI/2) para que la función llegue a 1.0 perservando la curva
        // f\left(d\right)=\sin\left(\left(\min\left(\max\left(\frac{-d}{0.3},\ 0\right),\ 1\right)\right)^{0.25}\cdot\frac{\pi}{2}\right)
        float lensScale = sin(pow(_clamp(-dist / u_refraction), 0.25) * 1.57079632679);
        // escala hacia el centro, segun lensScale
        // en desmos a = [0.0,1.0], P -> punto movible, Q = (0.5, 0.5) + (P - (0.5, 0.5)) * a
        vec2 lens = vScreenCenterUv + (screenUv - vScreenCenterUv) * lensScale;

        // obtener el pixel del fondo pre suavizado segun las coordenadas calculadas en lens
        vec4 blurred = texture(tDiffuse, lens);

        // --- Lighting ---
        // Top-half gradient (simulates light hitting the upper edge)
        // + bottom-half corner-darkening via rb3 (glass thickness illusion)
        float gradient = _clamp(clamp(m2.y, 0.0, 0.2) + 0.1) / 2.0
                       + _clamp(clamp(-m2.y, -1.0, 0.2) * rb3 + 0.1) / 2.0;
        // Combine blurred background + edge highlight (rb2) + gradient
        vec4 lighting = blurred + vec4(rb2) + gradient;

        // Tint the result with u_opacityColor
        vec3 finalColor = mix(lighting.rgb, u_opacityColor, u_opacity);
        fragColor = vec4(finalColor, transition);
    } else {
        // Fully outside the glass — transparent pixel (handled by blending)
        fragColor = vec4(0.0);
    }
}
