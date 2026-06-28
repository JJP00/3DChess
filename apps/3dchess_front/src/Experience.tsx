import { Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import MainMenu from './Screens/MainMenu.tsx';
import GameScene from './Screens/GameScene.tsx';

export default function Experience() {
  return (
    <Suspense>
      <Routes>
        <Route path="/" element={<MainMenu />} />
        <Route path="/play" element={<GameScene />} />
      </Routes>
    </Suspense>
  );
}
