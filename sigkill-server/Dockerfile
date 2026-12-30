FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
ARG JAR_FILE=build/libs/*.jar
COPY ${JAR_FILE} app.jar
RUN mkdir -p /app/logs /var/log/sigkill

ENV TZ=Asia/Seoul
# 한 대에서 방을 모두 메모리에 두는 작은 서버라, 메모리를 가장 적게 쓰는 SerialGC를 쓴다
ENV JAVA_TOOL_OPTIONS="-Duser.timezone=Asia/Seoul -Xmx384m -XX:+UseSerialGC -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/app/logs -XX:+ExitOnOutOfMemoryError"

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
