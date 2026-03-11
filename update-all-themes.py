import os
import glob

directories = ['app', 'components']

replacements = [
    ("#000000", "#F4F1EA"),
    ("#000", "#F4F1EA"),
    ("#FFFFFF", "#3D3830"),
    ("#FFF", "#3D3830"),
    ("#333", "#D2C9B3"),
    ("#222", "#D2C9B3"),
    ("#111", "#E8E2D1"),
    ("#666", "#7A756B"),
    ("#555", "#7A756B"),
    ("#444", "#7A756B"),
    ("#999", "#7A756B"),
    ("#AAA", "#7A756B"),
    ("#CCC", "#3D3830"),
    ("rgba(0, 0, 0, 0.85)", "rgba(244, 241, 234, 0.95)"),
    ("rgba(255,255,255,0.5)", "rgba(61, 56, 48, 0.5)"),
    ("rgba(255,255,255,0.6)", "rgba(61, 56, 48, 0.6)"),
    ("rgba(255,255,255,0.7)", "rgba(61, 56, 48, 0.7)"),
    ("rgba(255,255,255,0.08)", "rgba(61, 56, 48, 0.08)")
]

for d in directories:
    for root, _, files in os.walk(os.path.join(os.getcwd(), d)):
        for file in files:
            if file.endswith('.tsx') or file.endswith('.ts'):
                full_path = os.path.join(root, file)
                with open(full_path, 'r', encoding='utf-8') as f:
                    content = f.read()

                original_content = content

                for old_val, new_val in replacements:
                    content = content.replace("'" + old_val + "'", "'" + new_val + "'")
                    content = content.replace('"' + old_val + '"', '"' + new_val + '"')

                content = content.replace("active ? '#3D3830' : '#F4F1EA'", "active ? '#8BA390' : '#F4F1EA'")
                content = content.replace("active ? '#F4F1EA' : '#3D3830'", "active ? '#F4F1EA' : '#3D3830'")
                
                content = content.replace("withSpring(0.95)", "withSpring(0.98)")
                content = content.replace("backgroundColor: '#F4F1EA', flex: 1", "backgroundColor: '#F4F1EA', flex: 1") # Dummy

                if content != original_content:
                    with open(full_path, 'w', encoding='utf-8') as f:
                        f.write(content)
                    print("Updated", full_path)
