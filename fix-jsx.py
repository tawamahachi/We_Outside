import os
import re

directories = ['app', 'components']
files_to_update = []
for d in directories:
    for root, _, files in os.walk(d):
        for file in files:
            if file.endswith('.tsx') or file.endswith('.ts'):
                files_to_update.append(os.path.join(root, file))

for full_path in files_to_update:
    with open(full_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # 1. Regex to find attribute=colors.property (missing braces)
    # e.g. color=colors.textPrimary -> color={colors.textPrimary}
    new_content = re.sub(r'([a-zA-Z0-9_]+)=(colors\.[a-zA-Z0-9_]+)', r'\1={\2}', content)
    
    if new_content != content:
        with open(full_path, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print("Fixed syntax in", full_path)
