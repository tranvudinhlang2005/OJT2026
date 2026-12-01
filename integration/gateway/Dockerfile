FROM owasp/modsecurity-crs:nginx-alpine@sha256:e473af8dcd3ef1ecb9ad61622c0a1dc82a61b3db7844fdd500de228244e0e25f
USER root
RUN apk add --no-cache python3 curl
COPY nginx.conf /etc/nginx/nginx.conf
ARG LAB_HTTPS_PORT=8465
RUN test "$LAB_HTTPS_PORT" -ge 1024 && test "$LAB_HTTPS_PORT" -le 65535 \
    && sed -i "s/8465/$LAB_HTTPS_PORT/g" /etc/nginx/nginx.conf
COPY rules.conf /etc/nginx/ojt-waf.conf
COPY gateway.py /usr/local/bin/ojt-gateway.py
USER nginx
ENTRYPOINT ["python3", "-u", "/usr/local/bin/ojt-gateway.py"]
CMD []
