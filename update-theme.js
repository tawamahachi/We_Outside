const fs = require('fs');
const path = require('path');

const files = [
  'app/(tabs)/index.tsx',
  'app/(tabs)/profile.tsx',
  'app/(tabs)/map.tsx',
  'app/plan.tsx',
];

const colorMap = {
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
  '"#666"': '"#7A756B"',
  "'#555'": "'#7A756B'",
  '"#555"': '"#7A756B"',
  "'#444'": "'#7A756B'",
  '"#444"': '"#7A756B'",
  "'#999'": "'#7A756B'",
  '"#999"': '"#7A756B'",
  "'#AAA'": "'#7A756B'",
  '"#AAA"': '"#7A756B'",
  "'#CCC'": "'#3D3830'",
  '"#CCC"': '"#3D3830"',
  "'rgba(0, 0, 0, 0.85)'": "'rgba(244, 241, 234, 0.95)'",
  "'rgba(255,255,255,0.5)'": "'rgba(61, 56, 48, 0.5)'",
  "'rgba(255,255,255,0.6)'": "'rgba(61, 56, 48, 0.6)'",
  "'rgba(255,255,255,0.7)'": "'rgba(61, 56, 48, 0.7)'",
  "'rgba(255,255,255,0.08)'": "'rgba(61, 56, 48, 0.08)'"
};

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');
    
    // Replace colors using regex
    Object.keys(colorMap).forEach(key => {
      // Escape parentheses in keys like rgba(...)
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escapedKey, 'g');
      content = content.replace(regex, colorMap[key]);
    });

    content = content.replace(/active \? '#3D3830' : '#F4F1EA'/g, "active ? '#8BA390' : '#F4F1EA'");
    content = content.replace(/active \? '#F4F1EA' : '#3D3830'/g, "active ? '#F4F1EA' : '#3D3830'"); 
    content = content.replace(/withSpring\(0\.95\)/g, "withSpring(0.98)"); 
    
    fs.writeFileSync(filePath, content);
    console.log(`Updated ${file}`);
  }
});
