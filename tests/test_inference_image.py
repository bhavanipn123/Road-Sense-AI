import unittest
from io import BytesIO

from PIL import Image

from inference.main import decode_image


class DecodeImageTests(unittest.TestCase):
    def test_applies_exif_orientation_before_reporting_dimensions(self):
        source = Image.new("RGB", (3, 2), "red")
        exif = source.getexif()
        exif[274] = 6
        image_bytes = BytesIO()
        source.save(image_bytes, format="JPEG", exif=exif)

        width, height, image = decode_image(image_bytes.getvalue())

        self.assertEqual((width, height), (2, 3))
        self.assertEqual(image.size, (2, 3))
        self.assertEqual(image.mode, "RGB")

    def test_keeps_dimensions_unchanged_without_exif_rotation(self):
        image_bytes = BytesIO()
        Image.new("RGB", (3, 2), "blue").save(image_bytes, format="PNG")

        width, height, image = decode_image(image_bytes.getvalue())

        self.assertEqual((width, height), (3, 2))
        self.assertEqual(image.size, (3, 2))


if __name__ == "__main__":
    unittest.main()
