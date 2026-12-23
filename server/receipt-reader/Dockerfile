FROM python:3.13-slim
RUN pip install --no-cache-dir pillow==12.0.0
COPY reader.py /app/reader.py
USER nobody
CMD ["python", "-I", "/app/reader.py"]
