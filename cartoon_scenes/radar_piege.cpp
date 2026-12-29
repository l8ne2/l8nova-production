// Le radar qu'il a voulu pieger: six shots, Ricks Clips style, joined by radar_piege_timing.txt.
//   flash1  sunny street, Max rockets past the yellow speed camera, FLASH, pigeons scatter
//   idea    close-up in the window: panic turns to a smug grin, sunglasses go on
//   rev     he stops, reverses, then blasts past the camera again with a big grin
//   flash2  across the street a second camera flashes right in his face: shock and sweat
//   police  pulled over beside a blue cruiser with flashing lamps, Gus stern at the window
//   end     close-up: sunglasses slipped down the nose, deadpan stare at the camera
#include "kit/air.h"
#include "kit/car.h"
#include "kit/city.h"
#include "kit/fx.h"
#include "kit/people.h"
using namespace rk;

namespace {
constexpr double LANE = -3.35, BOX_X = 0, BOX_Z = -6.15;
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

double flashAt(double t, double f) {
  static const double left[] = {1, 0.62, 0.34, 0.15, 0.05};
  int n = (int)std::floor((t - f) * 30 + 1e-6);
  return t < f || n > 4 ? 0 : left[n];
}

W street(bool closeUp = false) {
  static N set = cityStreet();
  auto w = std::make_shared<World>("cityDay");
  w->sun({0.45, 0.85, -0.75});
  Look& L = w->look;
  L.sky = {"#5f7fce", "#86a0dd", "#c3d3ec"};
  L.clouds = 0.42;
  L.bank.reset();
  L.face.cast = "#dcd6ea";
  breathe(*w, {.place = "city"});
  if (closeUp) { L.hazeFrom = 0; L.hazeThin = 0; L.hazeLen = 38; }
  w->add(set);
  return w;
}

void farKerb(World& w, unsigned seed = 11) {
  std::vector<Parked> list;
  rng r(seed);
  const char* paint[] = {"#c9ccd6", "#1f4fa8", "#8a1a26", "#16202e", "#2c8a86", "#6d727c", "#d8d4cc"};
  const char* kind[] = {"sedan", "estate", "van", "sedan"};
  for (double x = -46; x < 60; x += 6.4) {
    if (r() < 0.62 && (x < -4 || x > 14)) {
      list.push_back({x + r() * 0.5, 0, 4.35, 0, paint[(int)(r() * 7)], kind[(int)(r() * 4)]});
    }
  }
  w.add(parked(list));
}

void shadowRound(World& w, vec3 at, double size) {
  w.nearShadow.at = at;
  w.nearShadow.size = size;
  w.farShadow.at = {at.x, 0, 0};
}

// ------------------------------------------------------------------ 1: flash1 (3.2 s)
W flash1() {
  auto w = street();
  farKerb(*w, 11);
  auto box = std::make_shared<SpeedCamera>(speedCamera(2.45, -0.16));
  box->node->pos = {BOX_X, WALK_Y, BOX_Z};
  w->add(box->node);
  auto birds = pigeons({{1.15, WALK_Y, -5.95}, {1.85, WALK_Y, -6.55}, {-1.0, WALK_Y, -6.75}, {-1.7, WALK_Y, -7.05}});
  w->add(birds.node);
  auto burst = std::make_shared<Star>(8, true);
  w->add(burst->node);

  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);

  constexpr double FLASH = 1.05, BRAKE_AT = 1.12;
  auto carX = [=](double t) {
    if (t < BRAKE_AT) return -13.0 + 14.5 * t;
    double u = std::min(t - BRAKE_AT, 1.45);
    return -13.0 + 14.5 * BRAKE_AT + 14.5 * u - 5.0 * u * u;
  };

  max->key({.t = 0, .dur = 0, .face = "drive", .pose = "drive", .yaw = -0.25, .wind = 1});
  max->key({.t = 0.55, .dur = 0.1, .face = "spot", .gaze = vec2{0.9, -0.25}});
  max->key({.t = 0.65, .dur = 0.16, .ease = "back", .yaw = 0.45, .tilt = -3});
  max->key({.t = FLASH + 0.02, .dur = 0.08, .face = "shock", .gaze = vec2{0.5, -0.2}, .lean = -4, .pop = 1});
  max->key({.t = BRAKE_AT + 0.08, .dur = 0.14, .lean = 14});
  max->key({.t = 1.55, .dur = 0.16, .face = "nervous", .lean = 0, .sweat = 1, .shake = 1, .squeeze = 1});
  max->blink({0.42, 2.35});
  seatDriver(*max, *c);
  max->live(*w);

  auto blue = trafficCar("sedan", "#1f4fa8");
  w->add(blue);
  walker(*w, "ivy", {-7.0, WALK_Y, -7.8}, {-3.5, WALK_Y, -7.8}, 1.1)->key({.t = FLASH + 0.1, .dur = 0.08, .face = "surprised"});
  walker(*w, "leo", {6.5, WALK_Y, 7.2}, {10.0, WALK_Y, 7.2}, 1.2);

  w->tick([=](double t, World& q) mutable {
    birds.put(t, FLASH);
    blue->pos = {-10.0 + 4.4 * t, 0, 0.25};
    double x = carX(t);
    c->put(x, 0, LANE, 0);
    c->roll(x);
    double spd = (carX(t + 0.01) - carX(t - 0.01)) / 0.02;
    c->spinBlur(Car::spinAt(std::max(0., spd)));
    double u = std::max(0., t - BRAKE_AT);
    double dive = 0.10 * smoothstep(0, 0.15, u) * (1 - smoothstep(0.65, 1.35, u));
    c->node->rot = quat::axis({0, 0, 1}, -dive);
    c->brakelights(smoothstep(0, 0.08, u) * (1 - smoothstep(1.2, 1.6, u)));

    double k = flashAt(t, FLASH);
    box->flash(k);
    q.flash = 0.34 * k;
    q.lamps.clear();
    if (k > 0) q.lamps.push_back({box->node->pos + box->node->rot * (box->lens + vec3{0.9, 0, 0.35}), {0.9, 0.95, 1}, 7.5 * k, 9});
    shadowRound(q, {x + 2, 0.5, LANE}, t < 1.6 ? 22 : 12);
  });
  w->lateTick([=](double t, World& q) {
    burst->show(flashAt(t, FLASH), box->node->pos + box->node->rot * box->lens, 1.6, q, 0.12);
  });
  w->camera = [=](double t, Camera& cam) {
    double x = carX(t);
    vec3 pos{track({{0, 6.2}, {1.2, 4.8}, {3.2, 5.2}}, t), track({{0, 1.85}, {1.2, 1.68}, {3.2, 1.58}}, t), -5.0};
    vec3 look{track({{0, -2.5}, {1.1, 0.5}, {3.2, x + 0.5}}, t), 1.35, track({{0, -3.5}, {1.1, -4.6}, {3.2, LANE}}, t)};
    cam.pos = pos;
    cam.lookAt(look, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 2: idea (3.0 s)
W idea() {
  auto w = street(true);
  farKerb(*w, 12);
  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  c->put(8.5, 0, LANE, 0);
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);

  max->key({.t = 0, .dur = 0, .face = "nervous", .pose = "drive", .yaw = 0.1, .sweat = 1});
  max->key({.t = 0.55, .dur = 0.14, .face = "suspicious", .gaze = vec2{0.6, -0.25}, .yaw = 0.35, .sweat = 0});
  max->key({.t = 1.15, .dur = 0.18, .ease = "back", .face = "smug", .gaze = vec2{0, 0}, .yaw = 0.08, .tilt = -4, .browR = 12});
  max->putOnShades(1.55, 0.72);
  max->key({.t = 2.35, .dur = 0.16, .face = "grin", .tilt = 3});
  max->blink({0.45});
  seatDriver(*max, *c);
  max->live(*w);

  shadowRound(*w, {8.5, 0.5, LANE}, 7);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {8.88, 1.38, LANE - 1.16};
    cam.lookAt({8.60, 1.07, LANE - 0.33}, track({{0, 0}, {1.6, -0.02}, {3.0, 0.02}}, t));
    cam.fov = 74;
  };
  return w;
}

// ------------------------------------------------------------------ 3: rev (3.8 s)
W rev() {
  auto w = street();
  farKerb(*w, 13);
  auto box = std::make_shared<SpeedCamera>(speedCamera(2.45, -0.16));
  box->node->pos = {BOX_X, WALK_Y, BOX_Z};
  w->add(box->node);
  auto birds = pigeons({{-1.2, WALK_Y, -6.3}, {-1.9, WALK_Y, -6.8}});
  w->add(birds.node);

  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);

  auto carX = [](double t) {
    return track({{0.0, 7.5}, {1.15, -5.8}, {1.55, -5.8}, {3.8, 18.0}}, t);
  };

  max->key({.t = 0, .dur = 0, .face = "grin", .pose = "drive", .yaw = -0.35, .shades = 1});
  max->key({.t = 1.1, .dur = 0.18, .face = "smug", .yaw = 0.2, .shades = 1});
  max->key({.t = 1.7, .dur = 0.18, .face = "laugh", .yaw = 0.1, .wind = 1, .shades = 1});
  seatDriver(*max, *c);
  max->live(*w);

  walker(*w, "gus", {2.0, WALK_Y, 7.2}, {5.2, WALK_Y, 7.2}, 0.8)->key({.t = 2.2, .dur = 0.1, .face = "surprised"});

  w->tick([=](double t, World& q) mutable {
    birds.put(t, 2.35);
    double x = carX(t);
    c->put(x, 0, LANE, 0);
    c->roll(x);
    double spd = std::abs((carX(t + 0.01) - carX(t - 0.01)) / 0.02);
    c->spinBlur(Car::spinAt(spd));
    c->brakelights(t > 1.0 && t < 1.55 ? 0.9 : 0.0);
    shadowRound(q, {x, 0.5, LANE}, 16);
  });
  w->camera = [=](double t, Camera& cam) {
    double x = carX(t);
    cam.pos = {4.5, 1.72, -5.65};
    cam.lookAt({track({{0, 1.5}, {1.25, -3.5}, {3.8, std::min(7.5, x)}}, t), 1.15, LANE + 0.2}, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 4: flash2 (3.2 s)
W flash2() {
  auto w = street(true);
  farKerb(*w, 14);
  auto box2 = std::make_shared<SpeedCamera>(speedCamera(1.2, 1.9));
  box2->node->pos = {6.2, WALK_Y, 5.85};
  box2->node->scl = vec3{1, 1, 1} * 1.12;
  w->add(box2->node);
  auto burst2 = std::make_shared<Star>(8, true);
  w->add(burst2->node);

  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);

  constexpr double FLASH = 0.85;
  auto carX = [](double t) {
    return track({{0.0, 2.0}, {0.9, 6.2}, {1.5, 7.6}, {3.2, 8.2}}, t);
  };

  max->key({.t = 0, .dur = 0, .face = "laugh", .pose = "drive", .yaw = 0.2, .wind = 1, .shades = 1});
  max->key({.t = FLASH + 0.04, .dur = 0.06, .face = "shock", .gaze = vec2{-0.9, -0.25}, .yaw = -0.35, .tilt = 5, .pop = 1, .shades = 1.25});
  max->key({.t = FLASH + 0.25, .dur = 0.12, .face = "nervousPeak", .sweat = 1, .shake = 1.8, .squeeze = 1, .shades = 1.25});
  max->key({.t = 1.8, .dur = 0.2, .face = "panic", .gaze = vec2{0.3, 0.05}, .shake = 1.4, .shades = 1.25});
  max->blink({FLASH + 0.02, 2.55});
  seatDriver(*max, *c);
  max->live(*w);

  w->tick([=](double t, World& q) mutable {
    double x = carX(t);
    c->put(x, 0, LANE, 0);
    c->roll(x);
    double spd = (carX(t + 0.01) - carX(t - 0.01)) / 0.02;
    c->spinBlur(Car::spinAt(std::max(0., spd)));
    double k = flashAt(t, FLASH);
    box2->flash(k);
    q.flash = 0.26 * k;
    q.look.expo = 1 + 0.5 * k;
    q.lamps.clear();
    if (k > 0) q.lamps.push_back({{x + 1.2, 1.35, LANE + 1.5}, {0.9, 0.95, 1}, 5.5 * k, 5});
    shadowRound(q, {x, 0.5, LANE}, 7.5);
  });
  w->lateTick([=](double t, World& q) {
    burst2->show(flashAt(t, FLASH), box2->node->pos + box2->node->rot * box2->lens, 3.2, q, 0.1);
  });
  w->camera = [=](double t, Camera& cam) {
    double x = carX(t);
    cam.pos = {x + 0.42, 1.40, LANE - 1.15};
    cam.lookAt({x + 0.12, 1.07, LANE - 0.33}, track({{0, 0}, {FLASH + 0.06, -0.05}, {3.2, 0.0}}, t));
    cam.fov = 75;
  };
  return w;
}

// ------------------------------------------------------------------ 5: police (3.6 s)
W police() {
  auto w = street();
  farKerb(*w, 15);
  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  c->put(11.0, 0, LANE, 0);
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);
  max->key({.t = 0, .dur = 0, .face = "nervous", .pose = "drive", .yaw = 0.5, .sweat = 1, .shake = 0.8, .shades = 1.25});
  max->key({.t = 1.8, .dur = 0.2, .face = "wince", .sweat = 1, .shades = 1.25});
  max->blink({0.95, 2.7});
  seatDriver(*max, *c);
  max->live(*w);

  auto cruiser = trafficCar("sedan", "#18397a");
  cruiser->pos = {5.2, 0, LANE};
  w->add(cruiser);

  auto gus = w->keep(std::make_shared<Actor>("gus", ActorOpt{.at = {10.55, 0, -4.65}, .base = 0.25}));
  w->add(gus->node);
  gus->key({.t = 0, .dur = 0, .face = "stern", .pose = "handOnHip"});
  gus->key({.t = 0.9, .dur = 0.22, .face = "talk", .pose = "point", .talk = "calm"});
  gus->key({.t = 2.4, .dur = 0.2, .face = "deadpan", .pose = "hipsHands", .talk = "off"});
  gus->blink({1.6});
  gus->live(*w);

  w->tick([=](double t, World& q) {
    bool blue = std::fmod(t, 0.44) < 0.22;
    q.lamps.clear();
    q.lamps.push_back({{5.4, 1.85, LANE}, blue ? color{0.18, 0.45, 1.0} : color{1.0, 0.18, 0.15}, 6.5, 11});
    shadowRound(q, {9.2, 0.5, LANE - 0.5}, 14);
  });
  w->camera = [](double t, Camera& cam) {
    cam.pos = {track({{0, 14.0}, {3.6, 13.1}}, t), 1.58, -5.45};
    cam.lookAt({9.2, 1.12, LANE - 0.25}, 0);
    cam.fov = 72;
  };
  return w;
}

// ------------------------------------------------------------------ 6: end (2.8 s)
W endShot() {
  auto w = street(true);
  farKerb(*w, 16);
  auto c = car({.type = "coupe", .col = "#e5b800", .plate = "RAD 77", .openDriverWindow = true});
  c->put(11.0, 0, LANE, 0);
  w->add(c->node);
  auto max = w->keep(std::make_shared<Actor>("max", ActorOpt{.at = c->hip, .seated = true, .armsFront = 0.12}));
  c->node->add(max->node);
  max->key({.t = 0, .dur = 0, .face = "wince", .pose = "drive", .yaw = 0.05, .sweat = 1, .shades = 1.25});
  max->key({.t = 0.9, .dur = 0.25, .face = "deadpan", .gaze = vec2{0, 0}, .yaw = 0.0, .tilt = 2, .sweat = 1, .shades = 1.25});
  max->blink({0.65, 2.0});
  seatDriver(*max, *c);
  max->live(*w);

  shadowRound(*w, {11.0, 0.5, LANE}, 6.5);
  w->camera = [](double t, Camera& cam) {
    cam.pos = {11.38, 1.38, LANE - track({{0, 1.18}, {2.8, 1.02}}, t)};
    cam.lookAt({11.10, 1.07, LANE - 0.33}, 0);
    cam.fov = 72;
  };
  return w;
}

}  // namespace

RK_SCENE(radar_piege) {
  return joinShots({
      {"flash1", 3.2, flash1},
      {"idea",   3.0, idea},
      {"rev",    3.8, rev},
      {"flash2", 3.2, flash2},
      {"police", 3.6, police},
      {"end",    2.8, endShot},
  });
}
