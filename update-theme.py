import os
import re

files = [
    'app/(tabs)/index.tsx',
    'app/(tabs)/profile.tsx',
    'app/(tabs)/map.tsx',
    'app/plan.tsx',
]

color_map = {
    "'#000000'": "'#F4F1EA'",
    "'#000'": "'#F4F1EA'",
    '"#000000"': '"#F4F1EA"',
    '"#000"': '"#F4F1EA"',
    "'#FFFFFF'": "'#3D3830'",
    "'#FFF'": "'#3D3830'",
    '"#FFFFFF"': '"#3D3830"',
    '"#FFF"': '"#3D3830"',
    "'#333'": "'#D2C9B3'",
    '"#333"': '"#D2C9B3"',
    "'#222'": "'#D2C9B3'",
    '"#222"': '"#D2C9B3"',
    "'#111'": "'#E8E2D1'",
    '"#111"': '"#E8E2D1"',
    "'#666'": "'#7A756B'",
    '"#666"': '"#7A756B'",
    "'#555'": "'#7A756B'",
    '"#555"': '"#7A756B'",
    "'#444'": "'#7A756B'",
    '"#444"': '"#7A756B'",
    "'#999'": "'#7A756B'",
    '"#999"': '"#7A756B'",
    "'#AAA'": "'#7A756B'",
    '"#AAA"': '"#7A756B'",
    "'#CCC'": "'#3D3830'",
    '"#CCC"': '"#3D3830'",
    "'rgba(0, 0, 0, 0.85)'": "'rgba(244, 241, 234, 0.95)'",
    "'rgba(255,255,255,0.5)'": "'rgba(61, 56, 48, 0.5)'",
    "'rgba(255,255,255,0.6)'": "'rgba(61, 56, 48, 0.6)'",
    "'rgba(255,255,255,0.7)'": "'rgba(61, 56, 48, 0.7)'",
    "'rgba(255,255,255,0.08)'": "'rgba(61, 56, 48, 0.08)'"
}

for file_path in files:
    full_path = os.path.join(os.getcwd(), file_path)
    if os.path.exists(full_path):
        with open(full_path, 'r', encoding='utf-8') as f:
            content = f.read()

        for k, v in color_map.items():
            content = content.replace(k, v)

        content = content.replace("active ? '#3D3830' : '#F4F1EA'", "active ? '#8BA390' : '#F4F1EA'")
        content = content.replace("active ? '#F4F1EA' : '#3D3830'", "active ? '#F4F1EA' : '#3D3830'")
        
        content = content.replace("withSpring(0.95)", "withSpring(0.98)")
        
        with open(full_path, 'w', encoding='utf-8') as f:
            f.write(content)
        print(f"Updated {file_path}")
