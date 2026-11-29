FROM owasp/modsecurity-crs:nginx-alpine@sha256:e473af8dcd3ef1ecb9ad61622c0a1dc82a61b3db7844fdd500de228244e0e25f
USER root
RUN apk add --no-cache python3 curl
COPY nginx.conf /etc/nginx/nginx.conf
COPY rules.conf /etc/nginx/ojt-waf.conf
COPY gateway.py /usr/local/bin/ojt-gateway.py
USER nginx
ENTRYPOINT ["python3", "-u", "/usr/local/bin/ojt-gateway.py"]
CMD []
