'use client';

import { useState, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, Camera, Check, Plus, Map, X, Upload } from 'lucide-react';
import dynamic from 'next/dynamic';

const LocationPickerMap = dynamic(() => import('@/components/LocationPickerMap'), { ssr: false });

export default function AddLocationPage() {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [coordinates, setCoordinates] = useState<{lat: number, lng: number} | null>(null);
  const [showMap, setShowMap] = useState(false);

  const handleAddressChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setAddress(value);

    if (value.length > 2) {
      setIsSearching(true);
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(value)}&limit=5`);
        const data = await response.json();
        setSuggestions(data);
      } catch (error: any) {
        console.error("Error fetching suggestions:", error.message || error);
      } finally {
        setIsSearching(false);
      }
    } else {
      setSuggestions([]);
    }
  };

  const selectSuggestion = (suggestion: any) => {
    setAddress(suggestion.display_name);
    setCoordinates({
      lat: parseFloat(suggestion.lat),
      lng: parseFloat(suggestion.lon)
    });
    setSuggestions([]);
  };
  const [vibes, setVibes] = useState<string[]>([]);
  const [environment, setEnvironment] = useState<string[]>([]);
  const [menuImage, setMenuImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const vibeOptions = ['Cozy', 'Lively', 'Romantic', 'Casual', 'Upscale', 'Trendy', 'Quiet'];
  const envOptions = ['Indoor', 'Outdoor', 'Rooftop', 'Garden', 'Patio', 'Live Music'];

  const toggleVibe = (vibe: string) => {
    setVibes(prev => 
      prev.includes(vibe) ? prev.filter(v => v !== vibe) : [...prev, vibe]
    );
  };

  const toggleEnv = (env: string) => {
    setEnvironment(prev => 
      prev.includes(env) ? prev.filter(e => e !== env) : [...prev, env]
    );
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setMenuImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setMenuImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    // Simulate API call
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSuccess(true);
      
      // Reset form after 3 seconds
      setTimeout(() => {
        setIsSuccess(false);
        setName('');
        setAddress('');
        setCoordinates(null);
        setVibes([]);
        setEnvironment([]);
        setMenuImage(null);
      }, 3000);
    }, 1500);
  };

  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 min-h-screen flex flex-col antialiased max-w-md mx-auto">
      {/* Header */}
      <div className="sticky top-0 z-50 flex w-full items-center justify-between bg-background-dark/90 backdrop-blur-md p-4 border-b border-white/10">
        <Link href="/" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">
          <ArrowLeft className="text-white size-6" />
        </Link>
        <h2 className="text-white text-lg font-bold leading-tight flex-1 text-center">Add New Spot</h2>
        <div className="size-10"></div> {/* Spacer for centering */}
      </div>

      <div className="flex-1 p-4 overflow-y-auto pb-24">
        {isSuccess ? (
          <div className="bg-primary/20 border border-primary/50 rounded-xl p-6 flex flex-col items-center justify-center text-center space-y-4 my-8">
            <div className="size-16 rounded-full bg-primary flex items-center justify-center text-background-dark">
              <Check className="size-8" />
            </div>
            <h3 className="text-xl font-bold text-white">Spot Added Successfully!</h3>
            <p className="text-slate-300">Thank you for contributing to the community. Your spot is now under review.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Info */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Basic Details</h3>
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Spot Name</label>
                <input 
                  type="text" 
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Amanzi Restaurant"
                  className="w-full bg-surface-dark border border-white/10 rounded-xl p-3 text-white placeholder:text-slate-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-300">Location / Address</label>
                  <button 
                    type="button" 
                    onClick={() => setShowMap(!showMap)}
                    className="text-xs text-primary flex items-center gap-1 hover:underline"
                  >
                    <Map className="size-3" />
                    {showMap ? 'Hide Map' : 'Pick on Map'}
                  </button>
                </div>
                
                {showMap && (
                  <div className="mb-3">
                    <LocationPickerMap 
                      onLocationSelect={(lat, lng, selectedAddress) => {
                        setCoordinates({lat, lng});
                        setAddress(selectedAddress);
                      }} 
                    />
                  </div>
                )}

                <div className="relative">
                  <input 
                    type="text" 
                    required
                    value={address}
                    onChange={handleAddressChange}
                    placeholder="Search for address or drop pin"
                    className="w-full bg-surface-dark border border-white/10 rounded-xl p-3 pl-10 text-white placeholder:text-slate-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                  />
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-slate-400" />
                  
                  {/* Suggestions Dropdown */}
                  {suggestions.length > 0 && (
                    <div className="absolute z-[100] top-full left-0 right-0 mt-2 bg-surface-dark border border-white/10 rounded-xl overflow-hidden shadow-2xl">
                      {suggestions.map((suggestion, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => selectSuggestion(suggestion)}
                          className="w-full text-left p-3 text-sm text-slate-300 hover:bg-white/5 border-b border-white/5 last:border-0 transition-colors"
                        >
                          {suggestion.display_name}
                        </button>
                      ))}
                    </div>
                  )}
                  
                  {isSearching && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
                {coordinates && (
                  <p className="text-xs text-slate-500 mt-1">
                    Coordinates: {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
                  </p>
                )}
              </div>
            </div>

            {/* Menu Upload */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Menu</h3>
              
              {menuImage ? (
                <div className="relative rounded-xl overflow-hidden border border-white/20 bg-surface-dark">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={menuImage} alt="Menu preview" className="w-full h-48 object-cover" />
                  <button 
                    type="button"
                    onClick={removeImage}
                    className="absolute top-2 right-2 p-1.5 bg-background-dark/80 backdrop-blur-md rounded-full text-white hover:bg-red-500/80 transition-colors"
                  >
                    <X className="size-4" />
                  </button>
                  <div className="absolute bottom-0 left-0 w-full bg-background-dark/80 backdrop-blur-md p-2 text-center text-xs text-primary font-medium">
                    Menu ready for AI scanning
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="border-2 border-dashed border-white/20 rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3 hover:border-primary/50 transition-colors bg-surface-dark/50"
                  >
                    <div className="size-12 rounded-full bg-white/5 flex items-center justify-center text-slate-400">
                      <Camera className="size-6" />
                    </div>
                    <div>
                      <p className="text-white font-medium text-sm">Take Photo</p>
                      <p className="text-[10px] text-slate-400 mt-1">Use camera</p>
                    </div>
                  </button>

                  <button 
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-white/20 rounded-xl p-6 flex flex-col items-center justify-center text-center gap-3 hover:border-primary/50 transition-colors bg-surface-dark/50"
                  >
                    <div className="size-12 rounded-full bg-white/5 flex items-center justify-center text-slate-400">
                      <Upload className="size-6" />
                    </div>
                    <div>
                      <p className="text-white font-medium text-sm">Upload Image</p>
                      <p className="text-[10px] text-slate-400 mt-1">From gallery</p>
                    </div>
                  </button>
                </div>
              )}
              
              <input 
                type="file" 
                accept="image/*" 
                capture="environment" 
                ref={cameraInputRef}
                onChange={handleImageUpload}
                className="hidden" 
              />
              <input 
                type="file" 
                accept="image/*" 
                ref={fileInputRef}
                onChange={handleImageUpload}
                className="hidden" 
              />
            </div>

            {/* Vibes */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Vibes</h3>
              <div className="flex flex-wrap gap-2">
                {vibeOptions.map(vibe => (
                  <button
                    key={vibe}
                    type="button"
                    onClick={() => toggleVibe(vibe)}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors border ${
                      vibes.includes(vibe) 
                        ? 'bg-primary text-background-dark border-primary' 
                        : 'bg-surface-dark text-slate-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {vibe}
                  </button>
                ))}
              </div>
            </div>

            {/* Environment */}
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">Environment</h3>
              <div className="flex flex-wrap gap-2">
                {envOptions.map(env => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => toggleEnv(env)}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors border ${
                      environment.includes(env) 
                        ? 'bg-primary text-background-dark border-primary' 
                        : 'bg-surface-dark text-slate-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Button */}
            <button 
              type="submit"
              disabled={isSubmitting || !name || !address}
              className="w-full bg-primary text-background-dark font-bold text-lg py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-8 shadow-[0_4px_20px_rgba(19,236,91,0.2)]"
            >
              {isSubmitting ? (
                <span className="animate-pulse">Adding Spot...</span>
              ) : (
                <>
                  <Plus className="size-5" />
                  Add Spot
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
