"""Controlled overlap test only. Input artwork and local derivatives stay in work/."""
from pathlib import Path

import cv2
import numpy as np
import pymupdf

for name, number in [('toys', 4), ('bunny', 3), ('sc21', 2)]:
    with pymupdf.open(Path('work', name + '.pdf')) as source, pymupdf.open() as output:
        # Resample to 6 pixels/mm, cut two equal widths with ~30 mm overlap.
        scale = 6 * 25.4 / 72
        pix = source[number - 1].get_pixmap(matrix=pymupdf.Matrix(scale, scale))
        image = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3)
        width = pix.width // 2 + 90
        # Offset the second sheet by 1 mm vertically.
        for crop in [image[6:, :width], image[:-6, -width:]]:
            page = output.new_page(width=width / scale, height=crop.shape[0] / scale)
            page.insert_image(page.rect, stream=cv2.imencode('.png', crop[:, :, ::-1])[1].tobytes())
        output.save(Path('work', name + 'Split.pdf'), deflate=True)
        height = pix.height // 2 + 90
        with pymupdf.open() as grid:
            for top in [0, pix.height - height]:
                for left in [0, pix.width - width]:
                    crop = image[top:top+height, left:left+width]
                    page = grid.new_page(width=width / scale, height=height / scale)
                    page.insert_image(page.rect, stream=cv2.imencode('.png', crop[:, :, ::-1])[1].tobytes())
            grid.save(Path('work', name + 'Grid.pdf'), deflate=True)
