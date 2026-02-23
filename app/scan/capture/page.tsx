'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Camera, Upload, Loader2 } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';

export default function CaptureMenu() {
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    setError(null);

    try {
      // Convert file to base64
      const reader = new FileReader();
      reader.readAsDataURL(file);
      
      reader.onload = async () => {
        const base64Data = reader.result?.toString().split(',')[1];
        if (!base64Data) {
          throw new Error("Failed to read image data");
        }

        const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY });
        
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            {
              inlineData: {
                data: base64Data,
                mimeType: file.type,
              }
            },
            {
              text: 'Extract the menu items and their prices from this image. Return a JSON array of objects, each with "name" (string), "price" (number), and "confidence" (string: "High", "Medium", or "Low").'
            }
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                  confidence: { type: Type.STRING }
                },
                required: ["name", "price", "confidence"]
              }
            }
          }
        });

        const text = response.text;
        if (text) {
          // Store results in localStorage or state management to pass to the results page
          localStorage.setItem('scanResults', text);
          localStorage.setItem('scanImage', reader.result as string);
          router.push('/scan');
        } else {
          throw new Error("No text returned from Gemini");
        }
      };
      
      reader.onerror = () => {
        throw new Error("Error reading file");
      };

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to scan menu");
      setIsScanning(false);
    }
  };

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col max-w-md mx-auto shadow-2xl overflow-hidden bg-background-light dark:bg-background-dark">
      {/* Header */}
      <div className="flex items-center px-4 py-4 pt-12 pb-4 justify-between bg-background-light dark:bg-background-dark sticky top-0 z-20 border-b border-slate-200 dark:border-white/10">
        <Link href="/" className="text-slate-900 dark:text-white flex size-10 shrink-0 items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 rounded-full transition-colors">
          <ArrowLeft className="size-6" />
        </Link>
        <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center pr-10">Scan Menu</h2>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-white">AI Menu Scanner</h1>
          <p className="text-slate-400 text-sm">Upload a photo of a menu to automatically extract items and prices.</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-500 p-4 rounded-xl text-sm w-full text-center">
            {error}
          </div>
        )}

        {isScanning ? (
          <div className="flex flex-col items-center justify-center space-y-4 py-12">
            <Loader2 className="size-12 text-primary animate-spin" />
            <p className="text-primary font-medium animate-pulse">Analyzing menu with Gemini AI...</p>
          </div>
        ) : (
          <div className="w-full space-y-4">
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="w-full relative group overflow-hidden rounded-3xl border-2 border-dashed border-primary/50 hover:border-primary bg-primary/5 hover:bg-primary/10 transition-all p-12 flex flex-col items-center justify-center gap-4"
            >
              <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center text-primary group-hover:scale-110 transition-transform duration-300">
                <Upload className="size-8" />
              </div>
              <div className="text-center z-10">
                <span className="text-primary font-bold block text-lg">Upload Menu Photo</span>
                <span className="text-xs text-slate-400 mt-2 inline-block">Supports JPG, PNG</span>
              </div>
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept="image/*"
              onChange={handleFileUpload}
            />
          </div>
        )}
      </div>
    </div>
  );
}
