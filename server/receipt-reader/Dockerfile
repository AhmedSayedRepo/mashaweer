FROM python:3.13-slim
# RapidOCR runs PaddleOCR's models. The headless OpenCV needs no system libraries.
RUN pip install --no-cache-dir pillow==12.0.0 "rapidocr[rtl]==3.10.0" onnxruntime==1.32.0 python-bidi==0.6.12 \
 && pip uninstall -y opencv-python \
 && pip install --no-cache-dir opencv-python-headless==5.1.0.95
COPY reader.py finder.py arabic.txt /app/
USER nobody
ENV HOME=/tmp
CMD ["python", "/app/reader.py"]
