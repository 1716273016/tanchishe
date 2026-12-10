import { useState, useEffect, useRef, useCallback } from 'react';

// Types
type Direction = { x: number; y: number };
type Position = { x: number; y: number };
type Difficulty = 'easy' | 'medium' | 'hard';
type GameState = 'idle' | 'playing' | 'paused' | 'gameover';

// Constants
const GRID_SIZE = 20;
const CELL_SIZE = 18;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;

const DIFFICULTY_CONFIG: Record<Difficulty, { speed: number; label: string; points: number }> = {
  easy: { speed: 150, label: '简单', points: 1 },
  medium: { speed: 100, label: '中等', points: 2 },
  hard: { speed: 65, label: '困难', points: 3 },
};

// Particle type
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
}

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameLoopRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const [gameState, setGameState] = useState<GameState>('idle');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    return parseInt(localStorage.getItem('snakeHighScore') || '0') || 0;
  });
  const [shaking, setShaking] = useState(false);

  // Game state refs (for use in game loop without re-renders)
  const snakeRef = useRef<Position[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const directionRef = useRef<Direction>({ x: 1, y: 0 });
  const nextDirectionRef = useRef<Direction>({ x: 1, y: 0 });
  const foodRef = useRef<Position>({ x: 15, y: 10 });
  const particlesRef = useRef<Particle[]>([]);
  const scoreRef = useRef(0);
  const gameStateRef = useRef<GameState>('idle');
  const difficultyRef = useRef<Difficulty>('medium');

  // Sync refs with state
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  // Spawn food
  const spawnFood = useCallback(() => {
    const snake = snakeRef.current;
    let pos: Position;
    do {
      pos = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
    } while (snake.some((s) => s.x === pos.x && s.y === pos.y));
    foodRef.current = pos;
  }, []);

  // Create particles
  const createParticles = useCallback((gridX: number, gridY: number) => {
    const cx = gridX * CELL_SIZE + CELL_SIZE / 2;
    const cy = gridY * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 / 8) * i;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * (2 + Math.random() * 2),
        vy: Math.sin(angle) * (2 + Math.random() * 2),
        life: 1,
        size: 2 + Math.random() * 3,
      });
    }
  }, []);

  // Draw game
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const snake = snakeRef.current;
    const food = foodRef.current;
    const direction = directionRef.current;
    const particles = particlesRef.current;

    // Clear
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE);
      ctx.stroke();
    }

    // Food glow
    const foodX = food.x * CELL_SIZE + CELL_SIZE / 2;
    const foodY = food.y * CELL_SIZE + CELL_SIZE / 2;
    const foodRadius = CELL_SIZE / 2 - 2;

    const glowGradient = ctx.createRadialGradient(foodX, foodY, 0, foodX, foodY, CELL_SIZE);
    glowGradient.addColorStop(0, 'rgba(255, 82, 82, 0.3)');
    glowGradient.addColorStop(1, 'rgba(255, 82, 82, 0)');
    ctx.fillStyle = glowGradient;
    ctx.fillRect(
      food.x * CELL_SIZE - CELL_SIZE / 2,
      food.y * CELL_SIZE - CELL_SIZE / 2,
      CELL_SIZE * 2,
      CELL_SIZE * 2
    );

    // Food body
    ctx.beginPath();
    ctx.arc(foodX, foodY, foodRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ff5252';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(foodX - 2, foodY - 2, foodRadius / 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fill();

    // Snake
    for (let i = snake.length - 1; i >= 0; i--) {
      const segment = snake[i];
      const x = segment.x * CELL_SIZE;
      const y = segment.y * CELL_SIZE;
      const padding = 1;

      if (i === 0) {
        // Head
        const gradient = ctx.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
        gradient.addColorStop(0, '#00f5a0');
        gradient.addColorStop(1, '#00d9f5');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, 5);
        ctx.fill();

        // Eyes
        const eyeSize = 3;
        ctx.fillStyle = '#0f0c29';
        if (direction.x === 1) {
          ctx.beginPath(); ctx.arc(x + CELL_SIZE - 6, y + 6, eyeSize, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + CELL_SIZE - 6, y + CELL_SIZE - 6, eyeSize, 0, Math.PI * 2); ctx.fill();
        } else if (direction.x === -1) {
          ctx.beginPath(); ctx.arc(x + 6, y + 6, eyeSize, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + 6, y + CELL_SIZE - 6, eyeSize, 0, Math.PI * 2); ctx.fill();
        } else if (direction.y === -1) {
          ctx.beginPath(); ctx.arc(x + 6, y + 6, eyeSize, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + CELL_SIZE - 6, y + 6, eyeSize, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(x + 6, y + CELL_SIZE - 6, eyeSize, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x + CELL_SIZE - 6, y + CELL_SIZE - 6, eyeSize, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // Body
        const alpha = 1 - (i / snake.length) * 0.5;
        const green = Math.floor(245 - (i / snake.length) * 80);
        const blue = Math.floor(160 - (i / snake.length) * 60);
        ctx.fillStyle = `rgba(0, ${green}, ${blue}, ${alpha})`;
        ctx.beginPath();
        ctx.roundRect(x + padding + 1, y + padding + 1, CELL_SIZE - (padding + 1) * 2, CELL_SIZE - (padding + 1) * 2, 4);
        ctx.fill();
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      p.vx *= 0.95;
      p.vy *= 0.95;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 82, 82, ${p.life})`;
      ctx.fill();
    }
  }, []);

  // Game update
  const update = useCallback(() => {
    if (gameStateRef.current !== 'playing') return;

    directionRef.current = { ...nextDirectionRef.current };
    const snake = snakeRef.current;
    const direction = directionRef.current;

    const head: Position = {
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y,
    };

    // Wall collision
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      handleGameOver();
      return;
    }

    // Self collision
    for (let i = 0; i < snake.length; i++) {
      if (head.x === snake[i].x && head.y === snake[i].y) {
        handleGameOver();
        return;
      }
    }

    snake.unshift(head);

    // Food collision
    const food = foodRef.current;
    if (head.x === food.x && head.y === food.y) {
      const points = DIFFICULTY_CONFIG[difficultyRef.current].points;
      scoreRef.current += points;
      setScore(scoreRef.current);
      createParticles(food.x, food.y);
      spawnFood();
    } else {
      snake.pop();
    }
  }, [createParticles, spawnFood]);

  // Game over handler
  const handleGameOver = useCallback(() => {
    setGameState('gameover');
    gameStateRef.current = 'gameover';

    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
      gameLoopRef.current = null;
    }

    // Update high score
    const currentScore = scoreRef.current;
    setHighScore((prev) => {
      if (currentScore > prev) {
        localStorage.setItem('snakeHighScore', String(currentScore));
        return currentScore;
      }
      return prev;
    });

    // Shake animation
    setShaking(true);
    setTimeout(() => setShaking(false), 400);
  }, []);

  // Game loop
  const startGameLoop = useCallback(() => {
    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
    }
    const speed = DIFFICULTY_CONFIG[difficultyRef.current].speed;
    gameLoopRef.current = window.setInterval(() => {
      update();
      draw();
    }, speed);
  }, [update, draw]);

  // Start game
  const startGame = useCallback(() => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    directionRef.current = { x: 1, y: 0 };
    nextDirectionRef.current = { x: 1, y: 0 };
    scoreRef.current = 0;
    setScore(0);
    particlesRef.current = [];

    spawnFood();
    setGameState('playing');
    gameStateRef.current = 'playing';

    // Small delay to ensure state is set
    setTimeout(() => {
      startGameLoop();
    }, 50);
  }, [spawnFood, startGameLoop]);

  // Toggle pause
  const togglePause = useCallback(() => {
    if (gameStateRef.current === 'playing') {
      setGameState('paused');
      gameStateRef.current = 'paused';
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
        gameLoopRef.current = null;
      }
    } else if (gameStateRef.current === 'paused') {
      setGameState('playing');
      gameStateRef.current = 'playing';
      startGameLoop();
    }
  }, [startGameLoop]);

  // Change direction
  const changeDirection = useCallback((newDir: Direction) => {
    const current = directionRef.current;
    // Prevent reversing
    if (current.x === -newDir.x && current.y === -newDir.y) return;
    if (current.x === newDir.x && current.y === newDir.y) return;
    nextDirectionRef.current = newDir;
  }, []);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          changeDirection({ x: 0, y: -1 });
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          changeDirection({ x: 0, y: 1 });
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          changeDirection({ x: -1, y: 0 });
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          changeDirection({ x: 1, y: 0 });
          break;
        case ' ':
          e.preventDefault();
          if (gameStateRef.current === 'playing' || gameStateRef.current === 'paused') {
            togglePause();
          }
          break;
        case 'Enter':
          if (gameStateRef.current === 'idle' || gameStateRef.current === 'gameover') {
            startGame();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [changeDirection, togglePause, startGame]);

  // Touch swipe controls
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
      };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!touchStartRef.current || !e.changedTouches.length) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      const elapsed = Date.now() - touchStartRef.current.time;

      if (elapsed > 500) return;

      const minSwipe = 20;
      if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) changeDirection({ x: 1, y: 0 });
        else changeDirection({ x: -1, y: 0 });
      } else {
        if (dy > 0) changeDirection({ x: 0, y: 1 });
        else changeDirection({ x: 0, y: -1 });
      }

      touchStartRef.current = null;
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchend', handleTouchEnd);
    };
  }, [changeDirection]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
    };
  }, []);

  // Initial canvas draw
  useEffect(() => {
    draw();
  }, [draw]);

  // Handle touch button press
  const handleTouchButton = (dir: string) => {
    switch (dir) {
      case 'up': changeDirection({ x: 0, y: -1 }); break;
      case 'down': changeDirection({ x: 0, y: 1 }); break;
      case 'left': changeDirection({ x: -1, y: 0 }); break;
      case 'right': changeDirection({ x: 1, y: 0 }); break;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f0c29] via-[#302b63] to-[#24243e] flex flex-col items-center justify-center text-white overflow-hidden touch-none">
      <div className="flex flex-col items-center gap-4 p-5 max-w-full">
        {/* Header */}
        <div className="text-center mb-2">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] bg-clip-text text-transparent tracking-wider">
            🐍 贪吃蛇
          </h1>
        </div>

        {/* Score Board */}
        <div className="flex gap-6 items-center justify-center">
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-xs uppercase tracking-wider text-white/60">分数</span>
            <span className="text-2xl font-bold text-[#00f5a0]">{score}</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-xs uppercase tracking-wider text-white/60">最高分</span>
            <span className="text-2xl font-bold text-[#f5a623]">{highScore}</span>
          </div>
        </div>

        {/* Canvas */}
        <div
          className={`relative rounded-xl overflow-hidden shadow-[0_0_40px_rgba(0,245,160,0.15),0_0_80px_rgba(0,217,245,0.08),inset_0_0_60px_rgba(0,0,0,0.3)] border border-white/10 ${shaking ? 'animate-shake' : ''}`}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="block bg-[#1a1a2e] max-w-[calc(100vw-40px)] max-h-[calc(100vw-40px)]"
            style={{ width: 'auto', height: 'auto' }}
          />

          {/* Pause Indicator */}
          {gameState === 'paused' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-10">
              <span className="text-xl font-semibold text-white/80 animate-pulse-glow">
                ⏸ 已暂停
              </span>
            </div>
          )}

          {/* Start Overlay */}
          {gameState === 'idle' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f0c29]/85 backdrop-blur-sm z-10 animate-fadeIn">
              <div className="text-2xl font-bold bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] bg-clip-text text-transparent mb-2">
                贪吃蛇
              </div>
              <div className="text-sm text-white/60 mb-5">选择难度开始游戏</div>
              <div className="flex flex-col items-center gap-3">
                <DifficultySelector difficulty={difficulty} onChange={setDifficulty} />
                <button
                  onClick={startGame}
                  className="px-8 py-3 rounded-full bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] text-[#0f0c29] font-semibold text-base cursor-pointer shadow-[0_4px_15px_rgba(0,245,160,0.3)] hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(0,245,160,0.4)] active:translate-y-0 transition-all"
                >
                  开始游戏
                </button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {gameState === 'gameover' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f0c29]/85 backdrop-blur-sm z-10 animate-fadeIn">
              <div className="text-2xl font-bold bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] bg-clip-text text-transparent mb-2">
                游戏结束
              </div>
              <div className="text-sm text-white/60 mb-5">得分: {score}</div>
              <div className="flex flex-col items-center gap-3">
                <DifficultySelector difficulty={difficulty} onChange={setDifficulty} />
                <button
                  onClick={startGame}
                  className="px-8 py-3 rounded-full bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] text-[#0f0c29] font-semibold text-base cursor-pointer shadow-[0_4px_15px_rgba(0,245,160,0.3)] hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(0,245,160,0.4)] active:translate-y-0 transition-all"
                >
                  重新开始
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Game Controls */}
        <div className="flex gap-3 mt-1">
          <button
            onClick={togglePause}
            className="px-5 py-2 rounded-full border border-white/15 bg-white/5 text-white/80 text-sm cursor-pointer hover:bg-white/12 hover:text-white transition-all"
          >
            {gameState === 'paused' ? '▶ 继续' : '⏸ 暂停'}
          </button>
          <button
            onClick={() => {
              if (gameLoopRef.current) {
                clearInterval(gameLoopRef.current);
                gameLoopRef.current = null;
              }
              setGameState('idle');
              gameStateRef.current = 'idle';
            }}
            className="px-5 py-2 rounded-full border border-white/15 bg-white/5 text-white/80 text-sm cursor-pointer hover:bg-white/12 hover:text-white transition-all"
          >
            🔄 重新开始
          </button>
        </div>

        {/* Touch Controls */}
        <div className="flex flex-col items-center gap-2 mt-3 md:hidden">
          <div className="flex justify-center gap-2">
            <div className="w-14 h-14" />
            <TouchButton dir="up" onPress={handleTouchButton} />
            <div className="w-14 h-14" />
          </div>
          <div className="flex justify-center gap-2">
            <TouchButton dir="left" onPress={handleTouchButton} />
            <TouchButton dir="down" onPress={handleTouchButton} />
            <TouchButton dir="right" onPress={handleTouchButton} />
          </div>
        </div>

        {/* Hint */}
        <div className="text-xs text-white/35 mt-2 text-center hidden md:block">
          方向键 / WASD 控制方向 · 空格键暂停
        </div>
      </div>
    </div>
  );
}

// Difficulty Selector Component
function DifficultySelector({
  difficulty,
  onChange,
}: {
  difficulty: Difficulty;
  onChange: (d: Difficulty) => void;
}) {
  const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
  const labels: Record<Difficulty, string> = { easy: '简单', medium: '中等', hard: '困难' };

  return (
    <div className="flex gap-2">
      {difficulties.map((d) => (
        <button
          key={d}
          onClick={() => onChange(d)}
          className={`px-4 py-2 rounded-full text-sm cursor-pointer transition-all ${
            difficulty === d
              ? 'bg-gradient-to-r from-[#00f5a0] to-[#00d9f5] text-[#0f0c29] font-semibold border-transparent'
              : 'border border-white/20 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
          }`}
        >
          {labels[d]}
        </button>
      ))}
    </div>
  );
}

// Touch Button Component
function TouchButton({ dir, onPress }: { dir: string; onPress: (dir: string) => void }) {
  const symbols: Record<string, string> = { up: '▲', down: '▼', left: '◀', right: '▶' };

  return (
    <button
      onTouchStart={(e) => {
        e.preventDefault();
        onPress(dir);
      }}
      onClick={() => onPress(dir)}
      className="w-14 h-14 rounded-xl border border-white/15 bg-white/6 text-white/80 text-xl flex items-center justify-center cursor-pointer active:bg-[#00f5a0]/20 active:border-[#00f5a0]/40 active:scale-95 transition-all touch-none select-none"
    >
      {symbols[dir]}
    </button>
  );
}
