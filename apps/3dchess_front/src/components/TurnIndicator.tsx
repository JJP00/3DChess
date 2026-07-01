import { Text } from '@react-three/drei';

interface TurnIndicatorProps {
  turn: 'w' | 'b';
}

export default function TurnIndicator({ turn }: TurnIndicatorProps) {
  return (
    <>
      <Text
        font="./fonts/ArchivoBlack-Regular.ttf"
        fontSize={0.75}
        color={turn === 'w' ? '#e4e1dc' : '#5f5f5f'}
        position={[0, -0.5, -5.8]}
        rotation={[Math.PI / 2, Math.PI, 0]}
        outlineWidth={0.03}
        outlineColor={turn === 'w' ? '#5f5f5f' : '#e4e1dc'}
      >
        {turn === 'w' ? "White's turn" : "Black's turn"}
      </Text>
      <Text
        font="./fonts/ArchivoBlack-Regular.ttf"
        fontSize={0.75}
        color={turn === 'w' ? '#e4e1dc' : '#5f5f5f'}
        position={[0, -0.5, 5.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        outlineWidth={0.03}
        outlineColor={turn === 'w' ? '#5f5f5f' : '#e4e1dc'}
      >
        {turn === 'w' ? "White's turn" : "Black's turn"}
      </Text>
    </>
  );
}
