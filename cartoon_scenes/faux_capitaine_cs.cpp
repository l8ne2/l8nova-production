// Le faux capitaine (Wilhelm Voigt, 1906) - v3 DYNAMIC EDITION
// 18 punchy Ricks Clips shots (avg 2.99 s/shot), synced to faux_capitaine.wav (53.80 s).
// Full acting: eye-first gaze darts, head yaw/tilt/lean, pop, ease="back", blinks, walk=1, pigeons & passing cars.
#include "kit/air.h"
#include "kit/car.h"
#include "kit/city.h"
#include "kit/fx.h"
#include "kit/people.h"
using namespace rk;

namespace {
using W = std::shared_ptr<World>;
using Stops = std::vector<std::pair<double, double>>;

double track(const Stops& k, double t) {
  if (t <= k.front().first) return k.front().second;
  if (t >= k.back().first) return k.back().second;
  size_t i = 0; while (t > k[i + 1].first) i++;
  auto slope = [&](size_t j) { return (k[j + 1].second - k[j].second) / (k[j + 1].first - k[j].first); };
  auto tangent = [&](size_t j) {
    if (j == 0 || j + 1 == k.size()) return 0.;
    double a = slope(j - 1), b = slope(j);
    return a * b <= 0 ? 0. : 2 * a * b / (a + b);
  };
  double h = k[i + 1].first - k[i].first, u = (t - k[i].first) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * k[i].second + (u3 - 2 * u2 + u) * h * tangent(i)
       + (-2 * u3 + 3 * u2) * k[i + 1].second + (u3 - u2) * h * tangent(i + 1);
}

void shadowRound(World& w, vec3 at, double size) {
  w.nearShadow.at = at;
  w.nearShadow.size = size;
  w.farShadow.at = {at.x, 0, 0};
}

N euroSquare() {
  static N set = [] {
    auto g = group();
    g->add(asphalt(-60, -14, 60, 14, 0));
    g->add(pavement(-60, -24, 60, -5.5, 0.5));
    g->add(pavement(-60, 5.5, 60, 24, 0.5));

    auto frip = building({
        .f = {
            .w = 13, .floors = 2, .brick = "#a6543e", .trim = "#dfd2b4", .seed = 2,
            .windows = 0, .top = 0, .quoins = true, .belts = true,
            .shops = {
                {.w = 6.5, .name = "FRIPERIE", .body = "#2e2030", .ink = "#f7e8c8", .awning = "#b8292e", .goods = 3, .icon = 4},
                {.w = 6.5, .name = "UNIFORMES", .body = "#1c334c", .ink = "#f7e8c8", .awning = "#1c334c", .goods = 3, .icon = 0, .doorRight = true},
            }},
        .depth = 10, .left = true, .right = true, .roof = 1});
    frip->pos = {-18, WALK_Y, -10.5};
    g->add(frip);

    auto mairie = building({
        .f = {
            .w = 16, .floors = 3, .brick = "#b58b5c", .trim = "#ebe1c6", .seed = 5,
            .windows = 0, .top = 2, .pilasters = true, .quoins = true, .belts = true,
            .shops = {
                {.w = 8.0, .name = "MAIRIE", .body = "#3d1d2e", .ink = "#f5d77a", .awning = "#7a1f28", .goods = 1, .icon = 0},
                {.w = 8.0, .name = "KOPENICK", .body = "#3d1d2e", .ink = "#f5d77a", .awning = "#7a1f28", .goods = 1, .icon = 0, .doorRight = true},
            }},
        .depth = 12, .left = true, .right = true, .roof = 1});
    mairie->pos = {-2, WALK_Y, -10.5};
    g->add(mairie);

    auto poste = building({
        .f = {
            .w = 14, .floors = 2, .brick = "#6d7d8c", .trim = "#e3dcc8", .seed = 9,
            .windows = 1, .top = 1, .belts = true,
            .shops = {
                {.w = 7.0, .name = "POSTE", .body = "#1e3a5f", .ink = "#f7e8c8", .awning = "#2c5096", .goods = 1, .icon = 2},
                {.w = 7.0, .name = "GARE", .body = "#233f2f", .ink = "#f7e8c8", .awning = "#233f2f", .goods = 0, .icon = 1, .doorRight = true},
            }},
        .depth = 10, .left = true, .right = true, .roof = 1});
    poste->pos = {16, WALK_Y, -10.5};
    g->add(poste);

    auto opp = building({
        .f = {.w = 48, .floors = 3, .brick = "#8f523e", .trim = "#d8cdb0", .seed = 14, .windows = 1, .top = 0, .belts = true, .detail = false},
        .depth = 10, .roof = 1});
    opp->pos = {24, WALK_Y, 12.5};
    opp->rot = quat::axis({0, 1, 0}, PI);
    g->add(opp);

    for (double x : {-16.0, -3.5, 14.5, 29.0}) g->add(streetLamp({x, WALK_Y, -6.1}, 0, 6.8));
    g->add(tree({-20.5, WALK_Y, -6.8}, {.h = 5.4, .seed = 2}));
    g->add(tree({14.8, WALK_Y, -7.2}, {.h = 5.8, .seed = 7}));
    g->add(tree({31.5, WALK_Y, -6.9}, {.h = 5.2, .seed = 11}));
    g->add(bench({-1.2, WALK_Y, -7.0}, 0));
    return g;
  }();
  return set;
}

N coinDesk(vec3 at) {
  auto g = group();
  g->pos = at;
  auto wood = surf("#6b4428", {.pattern = Pat::Planks});
  auto gold = surf("#e8be4a", {.pattern = Pat::Metal});
  auto chestMat = surf("#232b38", {.pattern = Pat::Metal});
  g->add(box({2.1, 0.12, 0.95}, {0, 0.86, 0}, wood));
  for (double lx : {-0.92, 0.92})
    for (double lz : {-0.38, 0.38})
      g->add(box({0.11, 0.86, 0.11}, {lx, 0.43, lz}, wood));
  g->add(box({0.58, 0.36, 0.42}, {-0.52, 1.10, 0}, chestMat));
  g->add(mesh(cylinderGeo(0.14, 0.14, 0.22, 18), gold, {0.15, 1.03, 0.08}));
  g->add(mesh(cylinderGeo(0.14, 0.14, 0.36, 18), gold, {0.48, 1.10, 0.02}));
  g->add(mesh(cylinderGeo(0.14, 0.14, 0.52, 18), gold, {0.81, 1.18, -0.05}));
  return g;
}

W squareWorld(const char* lookName = "cityDay", const char* tod = "morning", bool closeUp = false) {
  auto w = std::make_shared<World>(lookName);
  w->sun({0.42, 0.78, 0.62});
  Look& L = w->look;
  L.clouds = 0.35;
  L.bank.reset();
  L.face.cast = "#dcd6ea";
  breathe(*w, {.place = "city", .time = tod});
  if (closeUp) { L.hazeFrom = 0; L.hazeThin = 0; L.hazeLen = 36; }
  w->add(euroSquare());
  return w;
}

// ------------------------------------------------------------------ 1: hook_frip (2.4 s)
W hookFrip() {
  auto w = squareWorld("cityDay", "morning");
  auto birds = pigeons({{-12.0, WALK_Y, -6.5}, {-11.1, WALK_Y, -6.9}}); w->add(birds.node);
  auto sedan = trafficCar("sedan", "#233044"); w->add(sedan);

  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-13.0, WALK_Y, -7.8}, .base = 0.3}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "smug", .pose = "strut"});
  v->key({.t = 0.05, .dur = 1.9, .at = vec3{-11.2, WALK_Y, -7.8}, .walk = 1});
  v->key({.t = 0.85, .dur = 0.12, .gaze = vec2{0.8, 0.0}});
  v->key({.t = 1.0, .dur = 0.18, .ease = "back", .face = "grin", .yaw = 0.35, .tilt = -4, .pop = 1});
  v->blink({0.55, 1.85});
  v->live(*w);

  w->tick([=](double t, World&) {
    birds.put(t, 0.75);
    sedan->pos = {-22 + 8.5 * t, 0, 1.5};
  });
  shadowRound(*w, {-11.6, 0.5, -7.8}, 10);
  w->camera = [](double t, Camera& cam) {
    double px = track({{0, -12.6}, {2.4, -11.0}}, t);
    cam.pos = {px + 1.4, track({{0, 1.68}, {2.4, 1.52}}, t), track({{0, -1.8}, {2.4, -3.5}}, t)};
    cam.lookAt({px, 1.46, -8.2}, track({{0, -0.02}, {2.4, 0.01}}, t));
    cam.fov = lerp(70, 62, t / 2.4);
  };
  return w;
}

// ------------------------------------------------------------------ 2: stop_soldats (3.6 s)
W stopSoldats() {
  auto w = squareWorld("cityDay", "morning");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-11.4, WALK_Y, -7.6}, .base = 0.4}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "smug", .pose = "hipsHands", .yaw = 0.15});
  v->key({.t = 1.05, .dur = 0.08, .gaze = vec2{0.95, 0.0}});
  v->key({.t = 1.18, .dur = 0.18, .ease = "back", .face = "stern", .pose = "point", .yaw = 0.45, .tilt = -4, .pop = 1});
  v->key({.t = 2.1, .dur = 0.2, .face = "talk", .pose = "point", .talk = "calm"});
  v->blink({0.65, 2.8});
  v->live(*w);

  double endX[] = {-10.0, -9.1, -8.2};
  for (int i = 0; i < 3; i++) {
    auto s = w->keep(std::make_shared<Actor>("soldat", ActorOpt{.at = {endX[i] + 2.8, WALK_Y, -7.9 + i * 0.08}, .base = -0.35}));
    w->add(s->node);
    s->key({.t = 0, .dur = 0, .face = "content", .pose = "stand"});
    s->key({.t = 0.0, .dur = 1.35, .at = vec3{endX[i], WALK_Y, -7.9 + i * 0.08}, .walk = 1});
    s->key({.t = 1.45 + i * 0.08, .dur = 0.12, .gaze = vec2{-0.95, -0.1}});
    s->key({.t = 1.56 + i * 0.08, .dur = 0.16, .ease = "back", .face = "surprised", .pose = "brace", .yaw = -0.4, .pop = 1});
    s->key({.t = 2.35 + i * 0.08, .dur = 0.2, .face = "stern", .pose = "stand", .yaw = -0.25});
    s->blink({0.8 + i * 0.25, 2.9});
    s->live(*w);
  }
  shadowRound(*w, {-9.8, 0.5, -7.8}, 12);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {track({{0, -9.4}, {3.6, -9.8}}, t), 1.62, track({{0, 0.2}, {3.6, -0.8}}, t)};
    cam.lookAt({-9.8, 1.48, -8.0}, 0);
    cam.fov = 74;
  };
  return w;
}

// ------------------------------------------------------------------ 3: no_papers (2.8 s)
W noPapers() {
  auto w = squareWorld("cityDay", "morning", true);
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-11.2, WALK_Y, -7.5}, .base = 0.15}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "deadpan", .pose = "hipsHands", .yaw = -0.15});
  v->key({.t = 0.55, .dur = 0.1, .gaze = vec2{0.85, 0.0}});
  v->key({.t = 0.72, .dur = 0.16, .yaw = 0.28, .tilt = 3});
  v->key({.t = 1.35, .dur = 0.1, .gaze = vec2{-0.8, 0.05}});
  v->key({.t = 1.52, .dur = 0.18, .ease = "back", .face = "smug", .browR = 12, .yaw = -0.2, .tilt = -3});
  v->blink({0.42, 2.15});
  v->live(*w);
  shadowRound(*w, {-11.2, 0.5, -7.5}, 7);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {-11.2, 1.52, track({{0, -4.9}, {2.8, -5.35}}, t)};
    cam.lookAt({-11.2, 1.42, -7.5}, 0);
    cam.fov = 58;
  };
  return w;
}

// ------------------------------------------------------------------ 4: heels_click (2.7 s)
W heelsClick() {
  auto w = squareWorld("cityDay", "morning");
  double sx[] = {-10.2, -9.2, -8.2};
  for (int i = 0; i < 3; i++) {
    auto s = w->keep(std::make_shared<Actor>("soldat", ActorOpt{.at = {sx[i], WALK_Y, -7.7 + i * 0.06}, .base = -0.2}));
    w->add(s->node);
    s->key({.t = 0, .dur = 0, .face = "stern", .pose = "stand", .yaw = -0.15});
    s->key({.t = 0.55 + i * 0.06, .dur = 0.12, .ease = "back", .face = "cheerful", .pose = "brace", .yaw = 0.0, .tilt = -4, .lean = -3, .pop = 1});
    s->key({.t = 1.05 + i * 0.06, .dur = 0.18, .face = "talk", .pose = "stand", .talk = "calm"});
    s->key({.t = 2.15, .dur = 0.18, .face = "grin", .pose = "brace", .talk = "off"});
    s->blink({0.35 + i * 0.18});
    s->live(*w);
  }
  shadowRound(*w, {-9.2, 0.5, -7.7}, 9);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {track({{0, -9.0}, {2.7, -9.4}}, t), 1.56, track({{0, -2.1}, {2.7, -2.7}}, t)};
    cam.lookAt({-9.2, 1.46, -7.7}, track({{0, 0}, {0.7, -0.02}, {2.7, 0}}, t));
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 5: ex_prison (3.2 s)
W exPrison() {
  auto w = squareWorld("dusk", "dusk");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-7.6, WALK_Y, -7.6}, .base = 0.35}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "sad", .pose = "slump", .yaw = 0.2, .tilt = 6});
  v->key({.t = 0.0, .dur = 3.0, .at = vec3{-4.8, WALK_Y, -7.6}, .walk = 1});
  v->key({.t = 1.4, .dur = 0.25, .face = "tired", .gaze = vec2{0.0, 0.4}, .tilt = 9});
  v->blink({0.9, 2.3});
  v->live(*w);
  shadowRound(*w, {-6.0, 0.5, -7.6}, 9);
  w->camera = [](double t, Camera& cam) {
    double px = track({{0, -7.2}, {3.2, -5.0}}, t);
    cam.pos = {px + 0.8, 1.58, -3.9};
    cam.lookAt({px, 1.42, -7.6}, 0);
    cam.fov = 64;
  };
  return w;
}

// ------------------------------------------------------------------ 6: no_job (4.0 s)
W noJob() {
  auto w = squareWorld("dusk", "dusk", true);
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-5.0, WALK_Y, -7.6}, .base = 0.1}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "tired", .pose = "pockets", .gaze = vec2{0.0, 0.45}, .tilt = 7});
  v->key({.t = 1.1, .dur = 0.12, .gaze = vec2{-0.85, 0.0}});
  v->key({.t = 1.3, .dur = 0.22, .face = "sad", .yaw = -0.32, .tilt = 4});
  v->key({.t = 2.4, .dur = 0.12, .gaze = vec2{0.85, -0.2}});
  v->key({.t = 2.65, .dur = 0.22, .ease = "back", .face = "suspicious", .pose = "think", .browR = 14, .yaw = 0.28, .tilt = -4});
  v->blink({0.75, 1.9, 3.4});
  v->live(*w);
  shadowRound(*w, {-5.0, 0.5, -7.6}, 7);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {-5.0, 1.52, track({{0, -4.4}, {4.0, -5.2}}, t)};
    cam.lookAt({-5.0, 1.42, -7.6}, 0);
    cam.fov = lerp(64, 56, t / 4.0);
  };
  return w;
}

// ------------------------------------------------------------------ 7: eureka (2.5 s)
W eureka() {
  auto w = squareWorld("golden", "golden", true);
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-12.0, WALK_Y, -7.4}, .base = 0.05}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "suspicious", .pose = "think", .yaw = 0.2});
  v->key({.t = 0.5, .dur = 0.1, .gaze = vec2{0.0, -0.1}});
  v->key({.t = 0.62, .dur = 0.18, .ease = "back", .face = "grin", .pose = "handOnHip", .browR = 16, .yaw = 0.0, .tilt = -5, .pop = 1});
  v->key({.t = 1.65, .dur = 0.16, .face = "wink", .tilt = 4});
  v->blink({0.35});
  v->live(*w);
  shadowRound(*w, {-12.0, 0.5, -7.4}, 6);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {-12.0, 1.52, track({{0, -5.0}, {2.5, -5.45}}, t)};
    cam.lookAt({-12.0, 1.42, -7.4}, track({{0, 0}, {0.65, -0.025}, {2.5, 0}}, t));
    cam.fov = 56;
  };
  return w;
}

// ------------------------------------------------------------------ 8: march_wide (3.3 s)
W marchWide() {
  auto w = squareWorld("golden", "golden");
  auto birds = pigeons({{-6.0, WALK_Y, -6.5}, {-5.2, WALK_Y, -6.8}}); w->add(birds.node);
  walker(*w, "voigt", {-10.5, WALK_Y, -7.5}, {-2.0, WALK_Y, -7.5}, 1.85, {.face = "smug", .pose = "strut"});
  for (int i = 0; i < 3; i++) {
    walker(*w, "soldat", {-11.9 - i * 1.1, WALK_Y, -7.9 + i * 0.1}, {-3.4 - i * 1.1, WALK_Y, -7.9 + i * 0.1}, 1.85, {.face = "cheerful", .pose = "stand"});
  }
  auto sedan = trafficCar("sedan", "#232a36"); w->add(sedan);
  w->tick([=](double t, World&) {
    birds.put(t, 1.2);
    sedan->pos = {-16 + 6.5 * t, 0, 1.4};
  });
  w->camera = [](double t, Camera& cam) {
    double px = -9.5 + 1.85 * t;
    cam.pos = {px + 3.4, 1.66, -2.5};
    cam.lookAt({px - 0.6, 1.44, -7.8}, 0);
    cam.fov = 70;
  };
  return w;
}

// ------------------------------------------------------------------ 9: march_close (2.6 s)
W marchClose() {
  auto w = squareWorld("golden", "golden");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {-5.5, WALK_Y, -7.4}, .base = 0.25}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "grin", .pose = "strut", .yaw = 0.1});
  v->key({.t = 0.0, .dur = 2.6, .at = vec3{-1.0, WALK_Y, -7.4}, .walk = 1});
  v->key({.t = 1.0, .dur = 0.14, .ease = "back", .face = "laugh", .yaw = -0.15, .tilt = -4, .pop = 1});
  v->blink({0.6, 1.95});
  v->live(*w);
  for (int i = 0; i < 2; i++) {
    walker(*w, "soldat", {-7.0 - i * 1.1, WALK_Y, -8.1 + i * 0.15}, {-2.5 - i * 1.1, WALK_Y, -8.1 + i * 0.15}, 1.75, {.face = "happy", .pose = "stand"});
  }
  w->camera = [](double t, Camera& cam) {
    double px = -5.5 + 1.73 * t;
    cam.pos = {px + 1.8, 1.56, -4.1};
    cam.lookAt({px - 0.3, 1.45, -7.6}, 0);
    cam.fov = 62;
  };
  return w;
}

// ------------------------------------------------------------------ 10: mairie_arrive (2.4 s)
W mairieArrive() {
  auto w = squareWorld("cityDay", "day");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {1.5, WALK_Y, -7.4}, .base = 0.35}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "stern", .pose = "strut"});
  v->key({.t = 0.0, .dur = 1.9, .at = vec3{3.9, WALK_Y, -7.4}, .walk = 1});
  v->key({.t = 1.9, .dur = 0.18, .ease = "back", .face = "smug", .pose = "handOnHip", .pop = 1});
  v->blink({1.1});
  v->live(*w);
  for (int i = 0; i < 2; i++) {
    walker(*w, "soldat", {-0.3 + i * 0.9, WALK_Y, -7.9}, {2.0 + i * 0.9, WALK_Y, -7.9}, 1.25, {.face = "stern", .pose = "stand"});
  }
  shadowRound(*w, {3.8, 0.5, -7.6}, 13);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {track({{0, 3.6}, {2.4, 4.1}}, t), track({{0, 1.65}, {2.4, 1.8}}, t), track({{0, 1.2}, {2.4, 0.4}}, t)};
    cam.lookAt({3.9, track({{0, 2.5}, {2.4, 2.0}}, t), -9.6}, 0);
    cam.fov = 74;
  };
  return w;
}

// ------------------------------------------------------------------ 11: mayor_panic (1.8 s)
W mayorPanic() {
  auto w = squareWorld("cityDay", "day", true);
  auto m = w->keep(std::make_shared<Actor>("maire", ActorOpt{.at = {5.3, WALK_Y, -7.3}, .base = -0.15}));
  w->add(m->node);
  m->key({.t = 0, .dur = 0, .face = "surprised", .pose = "brace", .gaze = vec2{-0.85, 0.0}, .sweat = 0.6});
  m->key({.t = 0.25, .dur = 0.14, .ease = "back", .face = "panic", .pose = "armsUp", .sweat = 1, .shake = 1.6, .pop = 1});
  m->key({.t = 0.8, .dur = 0.14, .face = "talk", .gaze = vec2{0.6, -0.1}, .sweat = 1, .shake = 1.8, .talk = "worried"});
  m->blink({0.65, 1.4});
  m->live(*w);
  shadowRound(*w, {5.3, 0.5, -7.3}, 6.5);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {5.3, 1.54, track({{0, -4.8}, {1.8, -5.3}}, t)};
    cam.lookAt({5.3, 1.44, -7.3}, track({{0, 0}, {0.35, 0.03}, {1.8, 0}}, t));
    cam.fov = 58;
  };
  return w;
}

// ------------------------------------------------------------------ 12: point_soldat (3.0 s)
W pointSoldat() {
  auto w = squareWorld("cityDay", "day");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {4.1, WALK_Y, -7.3}, .base = 0.4}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "deadpan", .pose = "hipsHands", .yaw = 0.35});
  v->key({.t = 0.75, .dur = 0.1, .gaze = vec2{-0.95, 0.0}});
  v->key({.t = 0.9, .dur = 0.18, .ease = "back", .face = "grin", .pose = "point", .yaw = -0.35, .tilt = -4, .pop = 1});
  v->key({.t = 2.0, .dur = 0.18, .face = "smug", .pose = "point", .yaw = 0.25});
  v->blink({0.5, 2.3});
  v->live(*w);

  auto m = w->keep(std::make_shared<Actor>("maire", ActorOpt{.at = {5.35, WALK_Y, -7.3}, .base = -0.45}));
  w->add(m->node);
  m->key({.t = 0, .dur = 0, .face = "nervous", .pose = "armsUp", .sweat = 1, .shake = 1.0});
  m->key({.t = 1.15, .dur = 0.14, .ease = "back", .face = "terror", .pose = "brace", .sweat = 1, .shake = 2.0, .pop = 1});
  m->blink({0.85, 2.1});
  m->live(*w);

  auto s = w->keep(std::make_shared<Actor>("soldat", ActorOpt{.at = {3.1, WALK_Y, -7.7}, .base = 0.45}));
  w->add(s->node);
  s->key({.t = 0, .dur = 0, .face = "stern", .pose = "stand"});
  s->key({.t = 1.05, .dur = 0.14, .ease = "back", .face = "angry", .pose = "brace", .pop = 1});
  s->live(*w);

  shadowRound(*w, {4.3, 0.5, -7.4}, 10);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {track({{0, 4.3}, {3.0, 4.2}}, t), 1.62, track({{0, -0.6}, {3.0, -1.6}}, t)};
    cam.lookAt({4.3, 1.48, -7.4}, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 13: mandat_close (2.3 s)
W mandatClose() {
  auto w = squareWorld("cityDay", "day", true);
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {4.1, WALK_Y, -7.3}, .base = 0.1}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "deadpan", .pose = "point", .yaw = -0.15});
  v->key({.t = 0.55, .dur = 0.18, .ease = "back", .face = "talk", .pose = "point", .yaw = 0.08, .tilt = -4, .talk = "calm", .pop = 1});
  v->key({.t = 1.6, .dur = 0.18, .face = "grin", .pose = "handOnHip", .talk = "off"});
  v->blink({0.35, 1.9});
  v->live(*w);
  shadowRound(*w, {4.1, 0.5, -7.3}, 6.5);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {4.1, 1.52, track({{0, -4.9}, {2.3, -5.4}}, t)};
    cam.lookAt({4.1, 1.42, -7.3}, 0);
    cam.fov = 56;
  };
  return w;
}

// ------------------------------------------------------------------ 14: caisse_gold (3.8 s)
W caisseGold() {
  auto w = squareWorld("golden", "golden");
  w->add(coinDesk({4.6, WALK_Y, -7.4}));

  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {3.85, WALK_Y, -7.9}, .base = 0.25}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "grin", .pose = "handOnHip", .yaw = 0.15});
  v->key({.t = 1.2, .dur = 0.2, .ease = "back", .face = "laugh", .pose = "armsUp", .tilt = -5, .pop = 1});
  v->key({.t = 2.6, .dur = 0.2, .face = "smug", .pose = "hipsHands", .yaw = 0.3});
  v->blink({0.8, 2.3});
  v->live(*w);

  auto m = w->keep(std::make_shared<Actor>("maire", ActorOpt{.at = {5.35, WALK_Y, -7.9}, .base = -0.25}));
  w->add(m->node);
  m->key({.t = 0, .dur = 0, .face = "wince", .pose = "slump", .sweat = 1, .shake = 0.8});
  m->key({.t = 1.5, .dur = 0.2, .face = "sad", .pose = "slump", .sweat = 1, .shake = 1.2});
  m->blink({0.9, 2.5});
  m->live(*w);

  auto carEsc = car({.type = "sedan", .col = "#1f2b3a", .plate = "BER 06", .openDriverWindow = false});
  carEsc->put(6.4, 0, 1.4, 0);
  w->add(carEsc->node);

  shadowRound(*w, {4.6, 0.5, -7.4}, 11);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {4.6, 1.66, track({{0, -1.6}, {3.8, -2.5}}, t)};
    cam.lookAt({4.6, 1.38, -7.6}, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 15: escort_car (2.4 s)
W escortCar() {
  auto w = squareWorld("golden", "golden");
  auto birds = pigeons({{2.0, WALK_Y, -6.4}, {2.9, WALK_Y, -6.9}}); w->add(birds.node);
  auto carEsc = car({.type = "sedan", .col = "#1f2b3a", .plate = "BER 06", .openDriverWindow = false});
  w->add(carEsc->node);
  auto carX = [](double t) { return -5.0 + 6.5 * t; };
  w->tick([=](double t, World& q) mutable {
    birds.put(t, 0.8);
    double x = carX(t);
    carEsc->put(x, 0, -2.8, 0);
    carEsc->roll(x);
    carEsc->spinBlur(Car::spinAt(6.5));
    shadowRound(q, {x, 0.5, -2.8}, 14);
  });
  w->camera = [=](double t, Camera& cam) {
    double x = carX(t);
    cam.pos = {6.0, 1.62, -6.0};
    cam.lookAt({track({{0, -2.0}, {2.4, std::min(7.0, x)}}, t), 1.1, -2.8}, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 16: escape_poste (2.8 s)
W escapePoste() {
  auto w = squareWorld("dusk", "dusk");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {17.0, WALK_Y, -7.4}, .base = 0.35}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "smug", .pose = "strut"});
  v->key({.t = 0.0, .dur = 2.8, .at = vec3{21.5, WALK_Y, -7.4}, .walk = 1});
  v->key({.t = 1.1, .dur = 0.14, .gaze = vec2{-0.85, 0.0}});
  v->key({.t = 1.25, .dur = 0.18, .ease = "back", .face = "wink", .yaw = -0.35, .pop = 1});
  v->blink({0.65, 2.2});
  v->live(*w);
  w->camera = [](double t, Camera& cam) {
    double px = 17.5 + 1.45 * t;
    cam.pos = {px - 3.2, 1.64, -3.0};
    cam.lookAt({px + 0.5, 1.5, -8.5}, 0);
    cam.fov = 68;
  };
  return w;
}

// ------------------------------------------------------------------ 17: escape_gare (3.2 s)
W escapeGare() {
  auto w = squareWorld("dusk", "dusk");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {22.0, WALK_Y, -7.4}, .base = 0.4}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "grin", .pose = "strut"});
  v->key({.t = 0.0, .dur = 3.2, .at = vec3{27.8, WALK_Y, -7.4}, .walk = 1});
  v->key({.t = 1.4, .dur = 0.2, .face = "smug", .yaw = 0.4});
  v->blink({0.8, 2.4});
  v->live(*w);
  w->camera = [](double t, Camera& cam) {
    double px = 22.8 + 1.6 * t;
    cam.pos = {px + 3.6, 1.66, -2.8};
    cam.lookAt({px, 1.5, -8.5}, 0);
    cam.fov = 66;
  };
  return w;
}

// ------------------------------------------------------------------ 18a: end_voigt (2.7 s)
W endVoigt() {
  auto w = squareWorld("cityDay", "morning", true);
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {4.2, WALK_Y, -7.2}, .base = 0.05}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "deadpan", .pose = "hipsHands", .yaw = -0.1});
  v->key({.t = 0.9, .dur = 0.12, .gaze = vec2{0.0, 0.0}});
  v->key({.t = 1.05, .dur = 0.2, .ease = "back", .face = "wink", .pose = "shrug", .tilt = 5, .pop = 1});
  v->key({.t = 1.9, .dur = 0.2, .ease = "back", .face = "grin", .pose = "handOnHip", .tilt = -4});
  v->blink({0.55});
  v->live(*w);
  shadowRound(*w, {4.2, 0.5, -7.3}, 7);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {4.2, 1.52, track({{0, -4.5}, {2.7, -5.1}}, t)};
    cam.lookAt({4.2, 1.42, -7.3}, 0);
    cam.fov = 58;
  };
  return w;
}

// ------------------------------------------------------------------ 18b: end_all (2.3 s)
W endAll() {
  auto w = squareWorld("cityDay", "morning");
  auto v = w->keep(std::make_shared<Actor>("voigt", ActorOpt{.at = {4.2, WALK_Y, -7.2}, .base = 0.05}));
  w->add(v->node);
  v->key({.t = 0, .dur = 0, .face = "grin", .pose = "handOnHip"});
  v->key({.t = 0.35, .dur = 0.2, .ease = "back", .face = "laugh", .pose = "armsUp", .tilt = -5, .pop = 1});
  v->live(*w);

  auto s1 = w->keep(std::make_shared<Actor>("soldat", ActorOpt{.at = {3.1, WALK_Y, -7.7}, .base = 0.25}));
  auto s2 = w->keep(std::make_shared<Actor>("soldat", ActorOpt{.at = {5.3, WALK_Y, -7.7}, .base = -0.25}));
  w->add(s1->node); w->add(s2->node);
  s1->key({.t = 0, .dur = 0, .face = "laugh", .pose = "armsUp", .pop = 1});
  s2->key({.t = 0, .dur = 0, .face = "laugh", .pose = "relaxed", .pop = 1});
  s1->live(*w); s2->live(*w);

  shadowRound(*w, {4.2, 0.5, -7.4}, 10);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {4.2, 1.62, track({{0, -3.2}, {2.3, -1.8}}, t)};
    cam.lookAt({4.2, 1.48, -7.4}, 0);
    cam.fov = 70;
  };
  return w;
}

}  // namespace

RK_SCENE(faux_capitaine_cs) {
  return joinShots({
      {"hook_frip",     2.4, hookFrip},
      {"stop_soldats",  3.6, stopSoldats},
      {"no_papers",     2.8, noPapers},
      {"heels_click",   2.7, heelsClick},
      {"ex_prison",     3.2, exPrison},
      {"no_job",        4.0, noJob},
      {"eureka",        2.5, eureka},
      {"march_wide",    3.3, marchWide},
      {"march_close",   2.6, marchClose},
      {"mairie_arrive", 2.4, mairieArrive},
      {"mayor_panic",   1.8, mayorPanic},
      {"point_soldat",  3.0, pointSoldat},
      {"mandat_close",  2.3, mandatClose},
      {"caisse_gold",   3.8, caisseGold},
      {"escort_car",    2.4, escortCar},
      {"escape_poste",  2.8, escapePoste},
      {"escape_gare",   3.2, escapeGare},
      {"end_voigt",     2.7, endVoigt},
      {"end_all",       2.3, endAll},
  });
}
