const http = require('http');
const { Server } = require('socket.io');
const Redis = require('ioredis');

const PORT = process.env.SOCKET_PORT || 3001;
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'signal-socket-server',
        timestamp: new Date().toISOString(),
      })
    );
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// إعداد مشترِك Redis Pub/Sub (Subscriber)
const redisSubscriber = new Redis(REDIS_URL, {
  retryStrategy(times) {
    console.warn(`[إعادة الاتصال بـ Redis Sub] محاولة رقم ${times}`);
    return Math.min(times * 500, 3000);
  },
});

const CHANNELS = ['gym:reception', 'gym:admin', 'gym:pos'];

redisSubscriber.subscribe(...CHANNELS, (err, count) => {
  if (err) {
    console.error('❌ [خطأ اشتراك Redis Sub]: فشل الاشتراك في القنوات:', err);
  } else {
    console.log(`📡 [تم اتصال Redis Sub]: تم الاشتراك في ${count} قنوات: ${CHANNELS.join(', ')}`);
  }
});

// تحويل رسائل Redis Pub/Sub إلى غرف Socket.io المقابلة تلقائياً
redisSubscriber.on('message', (channel, message) => {
  try {
    const payload = JSON.parse(message);
    const room = channel.replace('gym:', ''); // 'reception', 'admin', 'pos'

    console.log(
      `⚡ [PubSub -> Socket.io]: قناة '${channel}' -> غرفة '${room}' | حدث: '${payload.event}'`
    );

    // بث الحدث إلى الغرفة المحددة
    io.to(room).emit(payload.event, payload.data);
    // بث الأحداث أيضاً إلى المستمع العام لمدير النظام
    io.to('global').emit(payload.event, payload);
  } catch (error) {
    console.error('❌ [خطأ معالجة PubSub]:', error);
  }
});

// إدارة اتصالات عملاء Socket.io والغرف
io.on('connection', (socket) => {
  console.log(`🔌 [اتصال عميل جديد]: معرف العميل: ${socket.id}`);

  // السماح للعميل بالانضمام للغرف المخصصة (reception, admin, pos, global)
  socket.on('join_room', (room) => {
    if (['reception', 'admin', 'pos', 'global'].includes(room)) {
      socket.join(room);
      console.log(`👤 [العميل ${socket.id}] انضم إلى غرفة: '${room}'`);
      socket.emit('joined_room_ack', { room, success: true });
    } else {
      socket.emit('error_msg', { message: `غرفة غير صالحة: ${room}` });
    }
  });

  socket.on('disconnect', () => {
    console.log(`🚪 [انقطاع اتصال العميل]: معرف العميل: ${socket.id}`);
  });
});

server.listen(PORT, () => {
  console.log(`🚀 [سيرفر Signal Socket.io اللحظي] يعمل بنجاح على http://localhost:${PORT}`);
  console.log(`💚 نقطة فحص الصحة: http://localhost:${PORT}/health`);
});
