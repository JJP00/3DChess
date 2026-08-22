import type { ReactDoctorConfig } from 'react-doctor/api';

export default {
  ignore: {
    files: ['dist/**', 'public/stockfish/**'],
    overrides: [
      {
        files: [
          'src/Experience.tsx',
          'src/Screens/MainMenu.tsx',
          'src/components/AnimatedPiece.tsx',
          'src/components/CapturedHud.tsx',
          'src/components/GlassButton.tsx',
          'src/components/GlassPanel.tsx',
          'src/components/SquareHighlight.tsx',
          'src/components/PawnPromotion.tsx',
          'src/components/Chessboard.tsx',
        ],
        rules: ['react-doctor/no-unknown-property', 'react/no-unknown-property'],
      },
      {
        files: [
          'src/AnimatedPiece.tsx',
          'src/Chessboard.tsx',
          'src/Experience.tsx',
          'src/class/piece.ts',
          'src/data/initialPieces.ts',
          'src/utils/CameraSnap.tsx',
          'src/utils/captureLogic.ts',
          'src/utils/fenTranslation.ts',
        ],
        rules: ['deslop/unused-file'],
      },
    ],
  },
} satisfies ReactDoctorConfig;
