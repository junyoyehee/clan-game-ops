# 설치 화면의 마을 그림을 새로 그린다. 게임의 그림은 쓰지 않는다: python3 installer/draw.py
import math, pathlib, random
random.seed(7)
W, H = 1600, 900
o = []
a = o.append
def ell(x, y, rx, ry, f, more=''): a(f'<ellipse cx="{x:g}" cy="{y:g}" rx="{rx:g}" ry="{ry:g}" fill="{f}" {more}/>')
def path(d, f, more=''): a(f'<path d="{d}" fill="{f}" {more}/>')
def hut(x, y, s, flag='#e8683f'):
    a(f'<g transform="translate({x} {y}) scale({s})">')
    ell(0, 6, 92, 20, '#efe0b0'); ell(0, 4, 74, 14, '#d8c48a')
    path('M-52 0V-48H52V0Q0 14-52 0Z', '#c98f55'); path('M10-48H52V0Q34 6 10 7Z', '#b07a45')
    for i in range(-44, 50, 14): path(f'M{i}-46V2', 'none', 'stroke="#9a6537" stroke-width="2.5" opacity=".55"')
    path('M-15 6V-26Q0-42 15-26V6Q0 9-15 6Z', '#4b2d1e'); path('M-11 5V-24Q0-36 11-24V5Z', '#ffc65a', 'class="glow"')
    path('M-76-40Q-40-62-8-122Q0-128 8-122Q40-62 76-40Q0-18-76-40Z', '#eeb24d')
    path('M8-122Q40-62 76-40Q50-31 22-29Q30-70 8-122Z', '#d3923a')
    for i in (-56, -34, -12, 12, 34, 56): path(f'M{i*.16:g}-114Q{i*.55:g}-70 {i}-34', 'none', 'stroke="#b57628" stroke-width="2.5" stroke-linecap="round" opacity=".7"')
    path('M-80-38Q0-10 80-38L76-28Q0-2-76-28Z', '#c78433')
    path('M0-122V-150', 'none', 'stroke="#7a4d2b" stroke-width="5" stroke-linecap="round"'); path('M2-150L32-141L2-131Z', flag)
    a('</g>')
def tree(x, y, s, c=('#3f8f52', '#57ad60', '#79c46d')):
    a(f'<g transform="translate({x} {y}) scale({s})">')
    ell(0, 2, 34, 8, '#0002'); path('M-7 2L-4-50H4L8 2Z', '#7d5232')
    ell(-20, -58, 26, 23, c[0]); ell(20, -60, 26, 24, c[0]); ell(0, -80, 32, 28, c[1]); ell(-8, -88, 16, 12, c[2]); a('</g>')
def pine(x, y, s):
    a(f'<g transform="translate({x} {y}) scale({s})"><path d="M-4 0V-14H4V0Z" fill="#6b4529"/>')
    for i, w in enumerate((30, 24, 17)): path(f'M{-w}-{12+i*22}L0-{54+i*22}L{w}-{12+i*22}Z', ('#22685a', '#2c7c67', '#3a9276')[i])
    a('</g>')
def man(x, y, s, skin, cloth, hair, cls):
    a(f'<g class="man {cls}" transform="translate({x} {y}) scale({s})">')
    ell(0, 2, 20, 5, '#0003'); path('M-9 0V-16H-2V0ZM2 0V-16H9V0Z', skin); path('M-15-12L-11-42Q0-50 11-42L15-12Q0-5-15-12Z', cloth)
    path('M-11-38L-19-22M11-38L20-26', 'none', f'stroke="{skin}" stroke-width="6" stroke-linecap="round"')
    ell(0, -58, 18, 17, skin); path('M-19-58Q-20-80 0-79Q20-80 19-58Q10-70 0-69Q-10-70-19-58Z', hair)
    ell(-6, -56, 2.2, 3, '#2a1a12'); ell(6, -56, 2.2, 3, '#2a1a12'); path('M-4-49Q0-45 4-49', 'none', 'stroke="#2a1a12" stroke-width="1.8" stroke-linecap="round"')
    ell(-11, -51, 3, 2, '#ef8d74', 'opacity=".7"'); ell(11, -51, 3, 2, '#ef8d74', 'opacity=".7"'); a('</g>')
a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">')
a('''<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#12304f"/><stop offset=".55" stop-color="#2f6f8f"/><stop offset="1" stop-color="#f0a765"/></linearGradient>
<linearGradient id="land" x2="0" y2="1"><stop stop-color="#5fa65a"/><stop offset="1" stop-color="#2f7350"/></linearGradient>
<linearGradient id="river" x2="0" y2="1"><stop stop-color="#7fd0e0"/><stop offset="1" stop-color="#2b8fb5"/></linearGradient>
<radialGradient id="warm"><stop stop-color="#ffd27a" stop-opacity=".85"/><stop offset="1" stop-color="#ffb04a" stop-opacity="0"/></radialGradient>
<radialGradient id="gate"><stop stop-color="#e6fffb"/><stop offset=".55" stop-color="#48d3cf"/><stop offset="1" stop-color="#127486"/></radialGradient></defs>''')
a(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
for _ in range(70):
    x, y = random.uniform(0, W), random.uniform(8, 300)
    ell(x, y, *(random.choice((1.2, 1.8, 2.6)),) * 2, '#fff6d8', f'class="star" style="animation-delay:-{random.uniform(0, 4):.1f}s"')
ell(1290, 130, 54, 54, '#ffe9ad'); ell(1290, 130, 92, 92, '#ffe9ad', 'opacity=".16"'); ell(1274, 118, 9, 9, '#f2d288'); ell(1306, 146, 13, 13, '#f2d288')
path('M0 430L150 300L270 400L430 235L600 410L760 300L930 430L1120 250L1290 410L1430 320L1600 430V620H0Z', '#3b6d87')
for x, y, w in ((430, 235, 58), (1120, 250, 56), (150, 300, 40), (760, 300, 38), (1430, 320, 36)):
    path(f'M{x-w} {y+w*1.02:g}L{x} {y}L{x+w} {y+w*.98:g}L{x+w*.4:g} {y+w*.72:g}L{x} {y+w*1.1:g}L{x-w*.45:g} {y+w*.72:g}Z', '#e8f3f3')
path('M0 470Q220 400 460 450T940 440T1600 460V640H0Z', '#4a8d72')
for i in range(34): pine(20 + i * 48 + random.uniform(-10, 10), 478 + 12 * math.sin(i), random.uniform(.55, .95))
path('M0 500Q400 440 820 480T1600 490V900H0Z', 'url(#land)')
path('M1060 484C1000 560 1270 600 1210 700S1330 830 1290 900H1480C1500 820 1340 760 1370 680S1130 560 1100 484Z', 'url(#river)')
for d in ('M1120 590Q1170 610 1200 640', 'M1290 700Q1270 740 1310 780', 'M1360 800Q1390 830 1390 870'): path(d, 'none', 'stroke="#dff6f6" stroke-width="5" stroke-linecap="round" class="wave" opacity=".75"')
ell(800, 700, 400, 96, '#dcc98d', 'opacity=".55"'); ell(800, 700, 260, 62, '#ead9a2', 'opacity=".7"')
path('M800 700Q560 660 330 640M800 700Q700 600 560 560M800 700Q980 640 1010 580M800 720Q760 820 640 900', 'none', 'stroke="#e2d09a" stroke-width="34" stroke-linecap="round" opacity=".7"')
# 문: 진짜 게임에 잇기
a('<g transform="translate(800 565)">'); ell(0, 6, 92, 18, '#0002'); path('M-78 6V-70A78 78 0 0 1 78-70V6H48V-68A48 48 0 0 0-48-68V6Z', '#8c9aa0'); path('M48 6V-68A48 48 0 0 0 0-116V-148A78 78 0 0 1 78-70V6Z', '#6f7e86')
for t in range(0, 181, 30): path(f'M{-48*math.cos(math.radians(t)):.0f} {-68-48*math.sin(math.radians(t)):.0f}L{-78*math.cos(math.radians(t)):.0f} {-70-78*math.sin(math.radians(t)):.0f}', 'none', 'stroke="#56656d" stroke-width="3"')
path('M-48 4V-68A48 48 0 0 1 48-68V4Z', '#24434e'); path('M-48 4V-68A48 48 0 0 1 48-68V4Z', 'url(#gate)', 'class="gate"'); path('M0-168L11-150L0-130L-11-150Z', '#48d3cf', 'class="gate"'); a('</g>')
for x, y, s in ((90, 600, .9), (1010, 566, .72), (560, 556, .7)): hut(x, y, s)
hut(320, 640, 1.12, '#2f9b93'); hut(1500, 610, 1.05, '#f2c14e'); hut(150, 800, 1.45)
for x, y, s in ((215, 560, 1), (450, 590, 1.1), (1420, 560, .9), (30, 700, 1.4), (1560, 780, 1.6), (1130, 800, 1.35)): tree(x, y, s)
tree(1500, 720, 1.05, ('#d9849b', '#ee9fb2', '#f9c3cf')); tree(430, 770, 1.15, ('#d9849b', '#ee9fb2', '#f9c3cf'))
# 모닥불: 시험 마을
a('<g class="fire" transform="translate(800 716)">'); ell(0, 0, 330, 130, 'url(#warm)', 'class="light"')
for t in range(0, 360, 36): ell(62 * math.cos(math.radians(t)), 14 + 18 * math.sin(math.radians(t)), 13, 9, '#8d8478')
path('M-44 16L40-4L46 6L-36 26ZM44 16L-40-4L-46 6L36 26Z', '#7a4a29')
a('<g class="flame">'); path('M0-112C34-70 46-44 40-14Q30 14 0 14T-40-14C-44-40-16-58 0-112Z', '#f2622e'); path('M2-78C24-48 32-32 26-10Q18 8 0 8T-26-10C-28-30-8-44 2-78Z', '#ffa733'); path('M0-42C12-26 16-16 13-4Q8 6 0 6T-13-4C-14-16-4-24 0-42Z', '#ffe98a'); a('</g></g>')
# 도우미들
man(640, 742, 1.25, '#c98a5e', '#2f9b93', '#3a2418', 'm1'); man(708, 800, 1.35, '#e0a67a', '#e8683f', '#241712', 'm2')
man(900, 798, 1.35, '#b87750', '#f2c14e', '#3a2418', 'm3'); man(968, 744, 1.25, '#e3ad83', '#7f6bb5', '#241712', 'm4')
a('</svg>')
out = pathlib.Path(__file__).parent.parent / 'apps/launch/setup/village.svg'
out.write_text('\n'.join(o), 'utf8')
