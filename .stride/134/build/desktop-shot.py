"""Saves one still of a window without raising or focusing it: python desktop-shot.py <hwnd> <out.png>"""
import ctypes
import sys

import win32gui
import win32ui
from PIL import Image

ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
hwnd = int(sys.argv[1])
left, top, right, bottom = win32gui.GetWindowRect(hwnd)
screen = win32gui.GetWindowDC(hwnd)
source = win32ui.CreateDCFromHandle(screen)
memory = source.CreateCompatibleDC()
bitmap = win32ui.CreateBitmap()
bitmap.CreateCompatibleBitmap(source, right - left, bottom - top)
memory.SelectObject(bitmap)
# PW_RENDERFULLCONTENT also draws what Chromium composes on the GPU.
if not ctypes.windll.user32.PrintWindow(hwnd, memory.GetSafeHdc(), 2):
    raise SystemExit("PrintWindow failed")
info = bitmap.GetInfo()
image = Image.frombuffer("RGB", (info["bmWidth"], info["bmHeight"]), bitmap.GetBitmapBits(True), "raw", "BGRX", 0, 1)

# Cut the invisible resize border that the window rectangle includes.
bounds = (ctypes.c_long * 4)()
ctypes.windll.dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(bounds), ctypes.sizeof(bounds))
image.crop((bounds[0] - left, bounds[1] - top, bounds[2] - left, bounds[3] - top)).save(sys.argv[2])
win32gui.DeleteObject(bitmap.GetHandle())
memory.DeleteDC()
source.DeleteDC()
win32gui.ReleaseDC(hwnd, screen)
