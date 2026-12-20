# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['driveguard_desktop.py'],
    pathex=[],
    binaries=[],
    datas=[('e:/cac ung dung tu dong cua BC TC/antigravity/giamsat_drive/frontend/dist', 'web'), ('e:/cac ung dung tu dong cua BC TC/antigravity/giamsat_drive/desktop/driveguard.ico', '.')],
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='DriveGuard',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=['e:/cac ung dung tu dong cua BC TC/antigravity/giamsat_drive/desktop/driveguard.ico'],
)
