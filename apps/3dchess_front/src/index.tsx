import './style.css';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { GameContextProvider } from './context/GameContext.tsx';
import { CapturedPiecesProvider } from './context/CapturedPiecesContext.tsx';
import AppLayout from './AppLayout.tsx';
import MainMenu from './Screens/MainMenu.tsx';
import GameScene from './Screens/GameScene.tsx';
import RootErrorBoundary from './components/RootErrorBoundary.tsx';

const rootElement = document.querySelector('#root');
if (!rootElement) throw new Error('Root element not found');

const root = ReactDOM.createRoot(rootElement);

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    ErrorBoundary: RootErrorBoundary,
    children: [
      { path: '/', element: <MainMenu /> },
      { path: '/play', element: <GameScene /> },
    ],
  },
]);

root.render(
  <GameContextProvider>
    <CapturedPiecesProvider>
      <RouterProvider router={router} />
    </CapturedPiecesProvider>
  </GameContextProvider>,
);
