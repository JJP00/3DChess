varying vec2 vUv;
uniform vec3 colorBase;

void main() {
  // 1.0 (opaco) en la base, 0.0 (transparente) en el tope
  float alpha = 1.0 - vUv.y;

  gl_FragColor = vec4(colorBase, alpha);
}
