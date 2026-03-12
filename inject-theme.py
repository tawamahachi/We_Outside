import os
import re

directories = ['app', 'components']
files_to_update = []

for d in directories:
    for root, _, files in os.walk(d):
        for file in files:
            if file.endswith('.tsx') or file.endswith('.ts'):
                if file != '_layout.tsx' and file != 'ThemeContext.tsx':
                    files_to_update.append(os.path.join(root, file))

for full_path in files_to_update:
    with open(full_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    original_content = content
    
    # We only inject useTheme if there are actually colors to replace
    # To be safe, just inject if we see #F4F etc that indicates it's a styled file
    if "'#F4F1EA'" in content or "'#3D3830'" in content or '"#F4F1EA"' in content or '"#3D3830"' in content:
        if "useTheme" not in content and "context/ThemeContext" not in content:
            last_import = list(re.finditer(r'^import .*;\n', content, re.MULTILINE))
            if last_import:
                last_idx = last_import[-1].end()
                content = content[:last_idx] + "import { useTheme } from '@/context/ThemeContext';\n" + content[last_idx:]
            else:
                content = "import { useTheme } from '@/context/ThemeContext';\n" + content
            
            # Inject const { colors, isDark } = useTheme(); into the main exported component
            # This regex looks for export default function Name() {
            content = re.sub(
                r'(export default function \w+\([^)]*\)\s*\{)',
                r'\1\n  const { colors, isDark } = useTheme();',
                content
            )

    replacements = {
        "'#F4F1EA'": "colors.background",
        '"#F4F1EA"': "colors.background",
        "'#E8E2D1'": "colors.surface",
        '"#E8E2D1"': "colors.surface",
        "'#3D3830'": "colors.textPrimary",
        '"#3D3830"': "colors.textPrimary",
        "'#7A756B'": "colors.textSecondary",
        '"#7A756B"': "colors.textSecondary",
        "'#D2C9B3'": "colors.border",
        '"#D2C9B3"': "colors.border",
        "'#8BA390'": "colors.primary",
        '"#8BA390"': "colors.primary",
        "'#D6A278'": "colors.accent",
        '"#D6A278"': "colors.accent",
        "'rgba(244, 241, 234, 0.95)'": "colors.overlay",
        "'rgba(61, 56, 48, 0.5)'": "colors.textSemi",
        "'rgba(61, 56, 48, 0.6)'": "colors.textSemi",
        "'rgba(61, 56, 48, 0.7)'": "colors.textSemi",
        "'rgba(61, 56, 48, 0.08)'": "colors.textSemi",
    }
    
    # We must be careful because string interpolation requires template literals if it was embedded in a string, but React Native styles are mostly exactly the string value: backgroundColor: '#FFF'
    for k, v in replacements.items():
        content = content.replace(k, v)

    # Convert template strings or concatenations (if any, though rare in inline styles)
    # The replacement above changes `color: '#F4F1EA'` to `color: colors.background` which is perfectly valid JS

    if content != original_content:
        with open(full_path, 'w', encoding='utf-8') as f:
            f.write(content)
        print("Updated", full_path)
