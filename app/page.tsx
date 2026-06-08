"use client";
import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stars, Float, MeshDistortMaterial, Environment } from '@react-three/drei';
import * as THREE from 'three';

function CoreEntity() {
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.x = state.clock.getElapsedTime() * 0.2;
      meshRef.current.rotation.y = state.clock.getElapsedTime() * 0.3;
    }
  });
  return (
    <Float speed={2} rotationIntensity={2} floatIntensity={2}>
      <mesh ref={meshRef} scale={1.5}>
        <icosahedronGeometry args={[2, 2]} />
        <MeshDistortMaterial color="#10b981" envMapIntensity={1} clearcoat={1} clearcoatRoughness={0.1} metalness={0.8} roughness={0.2} distort={0.4} speed={2} wireframe />
      </mesh>
    </Float>
  );
}

export default function Landing() {
  const router = useRouter();
  return (
    <div className="h-screen w-screen bg-zinc-950 text-white overflow-hidden relative font-sans">
      <div className="absolute inset-0 z-0">
        <Canvas camera={{ position: [0, 0, 10], fov: 45 }}>
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 10, 5]} intensity={2} color="#10b981" />
          <Stars radius={50} depth={50} count={3000} factor={4} saturation={0} fade speed={1} />
          <CoreEntity />
          <Environment preset="city" />
        </Canvas>
      </div>
      <div className="absolute inset-0 z-0 pointer-events-none bg-[radial-gradient(circle_at_center,_transparent_0%,_#050505_100%)]" />
      
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-center pointer-events-none">
        <h1 className="text-7xl font-black tracking-tighter mb-4 text-center drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]">
          WORLD-TREE <span className="text-emerald-500">OS</span>
        </h1>
        <p className="text-zinc-400 font-mono mb-12 tracking-widest uppercase">The Sovereign Gateway</p>
        <button 
          onClick={() => router.push('/login')}
          className="pointer-events-auto px-8 py-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-full font-mono text-sm tracking-widest hover:bg-emerald-500 hover:text-zinc-950 transition-all duration-300 backdrop-blur-md shadow-[0_0_20px_rgba(16,185,129,0.2)]"
        >
          INITIALIZE LOGIN SEQUENCE
        </button>
      </div>
    </div>
  );
}